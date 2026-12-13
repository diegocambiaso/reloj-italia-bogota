(function () {
  'use strict';

  const ZONES = {
    italy: {
      id: 'italy',
      name: 'Italia',
      subtitle: 'Roma · Europe/Rome',
      timeZone: 'Europe/Rome'
    },
    bogota: {
      id: 'bogota',
      name: 'Bogotá',
      subtitle: 'Colombia · America/Bogota',
      timeZone: 'America/Bogota'
    }
  };

  const THEME_STORAGE_KEY = 'reloj-italia-bogota-theme';

  let use12Hour = false;
  let direction = 'italy-to-bogota';

  const els = {
    formatButtons: document.querySelectorAll('.format-btn'),
    liveDiffText: document.getElementById('live-diff-text'),
    liveDiffOffsets: document.getElementById('live-diff-offsets'),

    italyTime: document.getElementById('italy-time'),
    italyDate: document.getElementById('italy-date'),
    italyOffset: document.getElementById('italy-offset'),
    italyPeriod: document.getElementById('italy-period'),

    bogotaTime: document.getElementById('bogota-time'),
    bogotaDate: document.getElementById('bogota-date'),
    bogotaOffset: document.getElementById('bogota-offset'),
    bogotaPeriod: document.getElementById('bogota-period'),

    sourceCityLabel: document.getElementById('source-city-label'),
    sourceTzLabel: document.getElementById('source-tz-label'),
    targetCityLabel: document.getElementById('target-city-label'),
    targetTzLabel: document.getElementById('target-tz-label'),

    converterTime: document.getElementById('converter-time'),
    converterDate: document.getElementById('converter-date'),
    convertedTime: document.getElementById('converted-time'),
    convertedDate: document.getElementById('converted-date'),
    dayShiftBadge: document.getElementById('day-shift-badge'),
    converterDiffNote: document.getElementById('converter-diff-note'),

    btnSwap: document.getElementById('btn-swap'),
    btnNow: document.getElementById('btn-now'),
    btnTheme: document.getElementById('btn-theme'),
    themeLabel: document.getElementById('theme-label')
  };

  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  function getPartsInTimeZone(date, timeZone) {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });

    const map = {};
    for (const part of formatter.formatToParts(date)) {
      if (part.type !== 'literal') {
        map[part.type] = Number(part.value);
      }
    }

    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: map.hour === 24 ? 0 : map.hour,
      minute: map.minute,
      second: map.second
    };
  }

  function getTimeZoneOffsetMinutes(date, timeZone) {
    const parts = getPartsInTimeZone(date, timeZone);
    const asUtcMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    const truncatedNowMs = Math.floor(date.getTime() / 1000) * 1000;
    return Math.round((asUtcMs - truncatedNowMs) / 60000);
  }

  function zonedWallTimeToUtcDate(wallTime, timeZone) {
    const guessUtcMs = Date.UTC(
      wallTime.year,
      wallTime.month - 1,
      wallTime.day,
      wallTime.hour,
      wallTime.minute,
      0
    );
    const offset1 = getTimeZoneOffsetMinutes(new Date(guessUtcMs), timeZone);
    const utcMs1 = guessUtcMs - offset1 * 60000;
    const offset2 = getTimeZoneOffsetMinutes(new Date(utcMs1), timeZone);
    return new Date(guessUtcMs - offset2 * 60000);
  }

  function formatUtcOffset(offsetMinutes) {
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const abs = Math.abs(offsetMinutes);
    const hours = Math.floor(abs / 60);
    const mins = abs % 60;
    return mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${pad2(mins)}`;
  }

  function formatTime(date, timeZone, options) {
    const { includeSeconds, is12Hour } = options;
    const parts = getPartsInTimeZone(date, timeZone);

    if (!is12Hour) {
      const base = `${pad2(parts.hour)}:${pad2(parts.minute)}`;
      return includeSeconds ? `${base}:${pad2(parts.second)}` : base;
    }

    const period = parts.hour >= 12 ? 'p.\u00A0m.' : 'a.\u00A0m.';
    const hour12 = parts.hour % 12 || 12;
    const base = `${pad2(hour12)}:${pad2(parts.minute)}`;
    return includeSeconds ? `${base}:${pad2(parts.second)} ${period}` : `${base} ${period}`;
  }

  function formatFullDate(date, timeZone) {
    const formatted = new Intl.DateTimeFormat('es-ES', {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(date);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  function formatHourDiff(diffMinutes) {
    const abs = Math.abs(diffMinutes);
    const hours = Math.floor(abs / 60);
    const mins = abs % 60;

    if (mins === 0) {
      return hours === 1 ? '1 hora' : `${hours} horas`;
    }
    return `${hours} h ${mins} min`;
  }

  function getItalySeasonLabel(offsetMinutes) {
    if (offsetMinutes === 120) {
      return 'CEST · Verano';
    }
    if (offsetMinutes === 60) {
      return 'CET · Invierno';
    }
    return formatUtcOffset(offsetMinutes);
  }

  function getDayPeriod(hour) {
    return hour >= 6 && hour < 19 ? 'Día' : 'Noche';
  }

  function computeDayShift(sourceParts, targetParts) {
    const sourceDayUtc = Date.UTC(sourceParts.year, sourceParts.month - 1, sourceParts.day);
    const targetDayUtc = Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day);
    return Math.round((targetDayUtc - sourceDayUtc) / 86400000);
  }

  function buildDiffSentence(italyOffsetMin, bogotaOffsetMin) {
    const diffMin = italyOffsetMin - bogotaOffsetMin;
    if (diffMin === 0) {
      return 'Italia y Bogotá tienen la misma hora';
    }
    const label = formatHourDiff(diffMin);
    return diffMin > 0
      ? `Italia está ${label} adelante de Bogotá`
      : `Italia está ${label} atrás de Bogotá`;
  }

  function updateClocks() {
    const now = new Date();

    const italyParts = getPartsInTimeZone(now, ZONES.italy.timeZone);
    const bogotaParts = getPartsInTimeZone(now, ZONES.bogota.timeZone);

    const italyOffsetMin = getTimeZoneOffsetMinutes(now, ZONES.italy.timeZone);
    const bogotaOffsetMin = getTimeZoneOffsetMinutes(now, ZONES.bogota.timeZone);

    els.italyTime.textContent = formatTime(now, ZONES.italy.timeZone, {
      includeSeconds: true,
      is12Hour: use12Hour
    });
    els.italyDate.textContent = formatFullDate(now, ZONES.italy.timeZone);
    els.italyOffset.textContent = `${formatUtcOffset(italyOffsetMin)} · ${getItalySeasonLabel(italyOffsetMin)}`;
    els.italyPeriod.textContent = getDayPeriod(italyParts.hour);

    els.bogotaTime.textContent = formatTime(now, ZONES.bogota.timeZone, {
      includeSeconds: true,
      is12Hour: use12Hour
    });
    els.bogotaDate.textContent = formatFullDate(now, ZONES.bogota.timeZone);
    els.bogotaOffset.textContent = `${formatUtcOffset(bogotaOffsetMin)} · COT`;
    els.bogotaPeriod.textContent = getDayPeriod(bogotaParts.hour);

    els.liveDiffText.textContent = buildDiffSentence(italyOffsetMin, bogotaOffsetMin);
    els.liveDiffOffsets.textContent = `Italia ${formatUtcOffset(italyOffsetMin)} · Bogotá ${formatUtcOffset(bogotaOffsetMin)}`;
  }

  function getActiveZones() {
    if (direction === 'italy-to-bogota') {
      return { source: ZONES.italy, target: ZONES.bogota };
    }
    return { source: ZONES.bogota, target: ZONES.italy };
  }

  function updateDirectionLabels() {
    const { source, target } = getActiveZones();
    els.sourceCityLabel.textContent = `Hora en ${source.name}`;
    els.sourceTzLabel.textContent = source.timeZone;
    els.targetCityLabel.textContent = `Equivale en ${target.name}`;
    els.targetTzLabel.textContent = target.timeZone;
  }

  function setConverterToNow() {
    const { source } = getActiveZones();
    const parts = getPartsInTimeZone(new Date(), source.timeZone);
    els.converterDate.value = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
    els.converterTime.value = `${pad2(parts.hour)}:${pad2(parts.minute)}`;
    updateConverter();
  }

  function parseConverterInputs() {
    const dateVal = els.converterDate.value;
    const timeVal = els.converterTime.value;
    if (!dateVal || !timeVal) {
      return null;
    }

    const dateParts = dateVal.split('-').map(Number);
    const timeParts = timeVal.split(':').map(Number);
    if (dateParts.length !== 3 || timeParts.length < 2) {
      return null;
    }

    const [year, month, day] = dateParts;
    const [hour, minute] = timeParts;
    if (
      !Number.isFinite(year) ||
      !Number.isFinite(month) ||
      !Number.isFinite(day) ||
      !Number.isFinite(hour) ||
      !Number.isFinite(minute)
    ) {
      return null;
    }

    return { year, month, day, hour, minute };
  }

  function updateConverter() {
    const wallTime = parseConverterInputs();
    if (!wallTime) {
      els.convertedTime.textContent = '—';
      els.convertedDate.textContent = 'Selecciona fecha y hora válidas';
      els.dayShiftBadge.textContent = '—';
      els.dayShiftBadge.classList.remove('is-shifted');
      els.converterDiffNote.textContent = '—';
      return;
    }

    const { source, target } = getActiveZones();
    const utcDate = zonedWallTimeToUtcDate(wallTime, source.timeZone);

    const sourceParts = getPartsInTimeZone(utcDate, source.timeZone);
    const targetParts = getPartsInTimeZone(utcDate, target.timeZone);
    const dayShift = computeDayShift(sourceParts, targetParts);

    els.convertedTime.textContent = formatTime(utcDate, target.timeZone, {
      includeSeconds: false,
      is12Hour: use12Hour
    });
    els.convertedDate.textContent = formatFullDate(utcDate, target.timeZone);

    if (dayShift === 0) {
      els.dayShiftBadge.textContent = 'Mismo día';
      els.dayShiftBadge.classList.remove('is-shifted');
    } else if (dayShift < 0) {
      els.dayShiftBadge.textContent = dayShift === -1 ? 'Día anterior' : `${dayShift} días`;
      els.dayShiftBadge.classList.add('is-shifted');
    } else {
      els.dayShiftBadge.textContent = dayShift === 1 ? 'Día siguiente' : `+${dayShift} días`;
      els.dayShiftBadge.classList.add('is-shifted');
    }

    const italyOffsetMin = getTimeZoneOffsetMinutes(utcDate, ZONES.italy.timeZone);
    const bogotaOffsetMin = getTimeZoneOffsetMinutes(utcDate, ZONES.bogota.timeZone);
    els.converterDiffNote.textContent = `Diferencia en esa fecha: ${buildDiffSentence(italyOffsetMin, bogotaOffsetMin)} (${formatUtcOffset(italyOffsetMin)} vs. ${formatUtcOffset(bogotaOffsetMin)}).`;
  }

  function startClockLoop() {
    updateClocks();
    const msUntilNextSecond = 1000 - (Date.now() % 1000) + 15;
    setTimeout(() => {
      updateClocks();
      setInterval(updateClocks, 1000);
    }, msUntilNextSecond);
  }

  function getSavedTheme() {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch (_) {
      return 'light';
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (_) {}
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    if (els.btnTheme) {
      const label = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
      els.btnTheme.setAttribute('aria-pressed', String(isDark));
      els.btnTheme.setAttribute('aria-label', label);
      els.btnTheme.setAttribute('title', label);
    }
    if (els.themeLabel) {
      els.themeLabel.textContent = isDark ? 'Modo claro' : 'Modo oscuro';
    }
  }

  function bindEvents() {
    els.formatButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIs12 = btn.dataset.format === '12';
        if (nextIs12 === use12Hour) {
          return;
        }
        use12Hour = nextIs12;
        els.formatButtons.forEach((item) => {
          const active = item === btn;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-pressed', String(active));
        });
        updateClocks();
        updateConverter();
      });
    });

    els.btnSwap.addEventListener('click', () => {
      direction = direction === 'italy-to-bogota' ? 'bogota-to-italy' : 'italy-to-bogota';
      updateDirectionLabels();
      updateConverter();
    });

    els.btnNow.addEventListener('click', setConverterToNow);
    if (els.btnTheme) {
      els.btnTheme.addEventListener('click', () => {
        const isDark = document.documentElement.dataset.theme === 'dark';
        const nextTheme = isDark ? 'light' : 'dark';
        applyTheme(nextTheme);
        saveTheme(nextTheme);
      });
    }
    els.converterTime.addEventListener('input', updateConverter);
    els.converterTime.addEventListener('change', updateConverter);
    els.converterDate.addEventListener('input', updateConverter);
    els.converterDate.addEventListener('change', updateConverter);
  }

  applyTheme(getSavedTheme());
  updateDirectionLabels();
  setConverterToNow();
  bindEvents();
  startClockLoop();
})();
