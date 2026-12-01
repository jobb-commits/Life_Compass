const CalExport = (function () {
    const CATEGORY_NAMES = {
        career: 'Career/Education',
        health: 'Health & Fitness',
        finance: 'Finance',
        relationships: 'Relationships/Social',
        hobbies: 'Skills/Hobbies'
    };

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function toLocalDateStr(date) {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    function parseLocalDate(value) {
        if (!value) return null;
        const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
        if (!m) return null;
        const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return isNaN(d.getTime()) ? null : d;
    }

    function daysUntil(deadline) {
        const d = parseLocalDate(deadline);
        if (!d) return null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return Math.round((d - today) / 86400000);
    }

    function compactDate(date) {
        return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
    }

    function allDayRange(deadline) {
        const start = parseLocalDate(deadline);
        if (!start) return null;
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
        return { start: compactDate(start), end: compactDate(end) };
    }

    function describe(goal) {
        const parts = [];
        if (goal.description) parts.push(goal.description);
        parts.push('Category: ' + (CATEGORY_NAMES[goal.category] || goal.category));
        parts.push('Added from Life Compass');
        return parts.join('\n');
    }

    function googleCalendarUrl(goal) {
        const range = allDayRange(goal.deadline);
        if (!range) return null;
        const params = new URLSearchParams({
            action: 'TEMPLATE',
            text: 'Goal deadline: ' + goal.title,
            dates: range.start + '/' + range.end,
            details: describe(goal)
        });
        return 'https://calendar.google.com/calendar/render?' + params.toString();
    }

    // ---- .ics helpers (RFC 5545) ----

    function icsEscape(text) {
        return String(text)
            .replace(/\\/g, '\\\\')
            .replace(/;/g, '\\;')
            .replace(/,/g, '\\,')
            .replace(/\r?\n/g, '\\n');
    }

    // Lines must be folded at 75 octets; continuation lines start with a space.
    function foldLine(line) {
        const encoder = new TextEncoder();
        const out = [];
        let current = '';
        let bytes = 0;
        for (const ch of line) {
            const size = encoder.encode(ch).length;
            if (bytes + size > 75) {
                out.push(current);
                current = ' ' + ch;
                bytes = 1 + size;
            } else {
                current += ch;
                bytes += size;
            }
        }
        out.push(current);
        return out.join('\r\n');
    }

    function utcStamp(date) {
        return date.getUTCFullYear() + pad(date.getUTCMonth() + 1) + pad(date.getUTCDate()) +
            'T' + pad(date.getUTCHours()) + pad(date.getUTCMinutes()) + pad(date.getUTCSeconds()) + 'Z';
    }

    function buildICS(goals) {
        const now = utcStamp(new Date());
        const lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Life Compass//Goal Deadlines//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'X-WR-CALNAME:Life Compass Deadlines'
        ];

        goals.forEach(function (goal) {
            const range = allDayRange(goal.deadline);
            if (!range) return;
            lines.push(
                'BEGIN:VEVENT',
                // Stable ID so re-importing updates the event instead of duplicating it
                'UID:goal-' + goal.id + '@life-compass',
                'DTSTAMP:' + now,
                'DTSTART;VALUE=DATE:' + range.start,
                'DTEND;VALUE=DATE:' + range.end,
                'SUMMARY:' + icsEscape('Goal deadline: ' + goal.title),
                'DESCRIPTION:' + icsEscape(describe(goal)),
                'CATEGORIES:' + icsEscape(CATEGORY_NAMES[goal.category] || goal.category),
                // Deadlines should not mark the whole day as "busy"
                'TRANSP:TRANSPARENT',
                // Reminder at 9am the day before
                'BEGIN:VALARM',
                'ACTION:DISPLAY',
                'DESCRIPTION:' + icsEscape('Due tomorrow: ' + goal.title),
                'TRIGGER:-PT15H',
                'END:VALARM',
                'END:VEVENT'
            );
        });

        lines.push('END:VCALENDAR');
        return lines.map(foldLine).join('\r\n') + '\r\n';
    }

    // Goals worth exporting: has a valid deadline and is not finished yet
    function pendingWithDeadlines(goals) {
        return goals.filter(function (g) {
            return g.deadline && !g.completed && parseLocalDate(g.deadline);
        });
    }

    // Builds the file and triggers a download. Returns how many deadlines were exported.
    function downloadICS(goals) {
        const eligible = pendingWithDeadlines(goals);
        if (eligible.length === 0) return 0;

        const blob = new Blob([buildICS(eligible)], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'life-compass-deadlines.ics';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        return eligible.length;
    }

    return {
        toLocalDateStr: toLocalDateStr,
        parseLocalDate: parseLocalDate,
        daysUntil: daysUntil,
        googleCalendarUrl: googleCalendarUrl,
        buildICS: buildICS,
        pendingWithDeadlines: pendingWithDeadlines,
        downloadICS: downloadICS
    };
})();
