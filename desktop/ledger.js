"use strict";
var Ledger;
(function (Ledger) {
    function scalar(token, el) {
        if (/^(['"])[\w:-]*\1$/.test(token))
            return token.slice(1, -1);
        if (/^-?\d+$/.test(token))
            return Number(token);
        if (['true', 'false'].includes(token))
            return token === 'true';
        if (token === 'this.value')
            return el.value;
        if (token === '+this.value')
            return +el.value;
        if (token === 'this.checked')
            return el.checked;
        throw Error('无效参数');
    }
    function commands(command, el, registry) {
        return command.split(';').filter(Boolean).map(part => {
            const match = /^([a-zA-Z]+)\((.*)\)$/.exec(part);
            if (!match || !Object.prototype.hasOwnProperty.call(registry, match[1]))
                throw Error('无法识别的操作');
            const args = match[2] ? match[2].split(',').map(token => scalar(token, el)) : [];
            return () => registry[match[1]](...args);
        });
    }
    Ledger.commands = commands;
})(Ledger || (Ledger = {}));
// The content key is never exported from WebCrypto. Only its encrypted envelopes persist.
var Ledger;
(function (Ledger) {
    const bytes = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const text = (s) => new TextEncoder().encode(s);
    async function derive(password, salt) {
        if (bytes(salt).length !== 16)
            throw Error('账本格式错误');
        const seed = await crypto.subtle.importKey('raw', text(password), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: bytes(salt) }, seed, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    Ledger.derive = derive;
    // A legacy password-only vault uses the derived bytes directly.
    async function sessionBytes(password, salt) {
        if (bytes(salt).length !== 16)
            throw Error('账本格式错误');
        const seed = await crypto.subtle.importKey('raw', text(password), 'PBKDF2', false, ['deriveBits']);
        const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: bytes(salt) }, seed, 256));
        try {
            return btoa(String.fromCharCode(...bits));
        }
        finally {
            bits.fill(0);
        }
    }
    Ledger.sessionBytes = sessionBytes;
    async function master(raw) {
        const material = bytes(raw);
        if (material.length !== 32)
            throw Error('密钥长度异常');
        try {
            return await crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt']);
        }
        finally {
            material.fill(0);
        }
    }
    Ledger.master = master;
    async function unwrap(header, password, mode, read) {
        if (mode !== 'password' && mode !== 'recovery')
            throw Error('解锁方式无效');
        if (!header.keys)
            throw Error('此账本尚未启用恢复码');
        const secret = mode === 'recovery' ? password.trim() : password;
        return read(await derive(secret, header.salt), mode, header.keys[mode]);
    }
    Ledger.unwrap = unwrap;
})(Ledger || (Ledger = {}));
// Strict core shared by Mac, Secure and Demo. Presentation never mutates the event list.
var Ledger;
(function (Ledger) {
    class State {
        constructor(replay) {
            this.replay = replay;
            this.recent = [];
        }
        load(rows) {
            const events = rows.map(x => JSON.parse(x));
            const db = this.replay(events);
            return this.current = { events, db, rows: rows.slice() };
        }
        visit(id) { this.recent = [id, ...this.recent.filter(x => x !== id)].slice(0, 5); }
        visited() { return this.recent.slice(); }
    }
    Ledger.State = State;
    function rotate(names, prefix) {
        const files = names.filter(n => n.startsWith(prefix) && /^UNIT-[a-f0-9]{12}-\d{4}-\d\d-\d\d\.unit4$/.test(n)).sort().reverse();
        const weeks = new Set();
        return files.filter((name, i) => {
            const day = Date.parse(name.slice(-16, -6));
            if (!Number.isFinite(day))
                return false;
            const week = Math.floor((day + 3 * 86400000) / 604800000);
            const keep = i < 7 || (!weeks.has(week) && weeks.size < 5);
            weeks.add(week);
            return !keep;
        });
    }
    Ledger.rotate = rotate;
    function anonymize(input, id) {
        const leases = new Set(input.filter(x => x.type === 'lease' && x.who === id).map(x => x.id));
        const related = new Set([id, ...leases]);
        for (const e of input)
            if (e.who === id || related.has(e.target || '') || related.has(e.lease || '') || related.has(e.utilityLease || ''))
                related.add(e.id);
        const files = new Set(input.filter(x => (x.type === 'file' && related.has(x.target || '')) || (x.pdf12 && related.has(x.id)) || (x.type === 'fileLease' && related.has(x.lease || ''))).map(x => x.type === 'fileLease' ? x.fileId : x.id));
        return input.flatMap((event) => {
            const e = { ...event };
            if (e.type === 'file' && files.has(e.id) || e.type === 'fileLease' && files.has(e.fileId))
                return [];
            if (files.has(e.id))
                delete e.pdf12;
            if (e.id === id || e.target === id && e.type === 'profile') {
                const reduced = { id: e.id, type: e.type, v: 1, name: '已匿名 · ' + id.slice(0, 8), redacted: true };
                if (e.target)
                    reduced.target = e.target;
                if (e.day)
                    reduced.day = e.day;
                return [reduced];
            }
            if (related.has(e.id)) {
                for (const field of ['note', 'memo', 'contact', 'documentNo', 'wechat', 'repairPhone', 'address'])
                    delete e[field];
                if (e.reason)
                    e.reason = '已匿名';
                if (e.vendor && e.category !== '中介费')
                    e.vendor = '已匿名';
            }
            return [e];
        });
    }
    Ledger.anonymize = anonymize;
    function numberTime(value) {
        const d = new Date(value);
        if (!Number.isFinite(d.getTime()))
            return '—';
        const pad = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }
    Ledger.numberTime = numberTime;
})(Ledger || (Ledger = {}));
