const TENTHS_OF_MS_PER_MICRODAY = 864;
const BINARY_TICKS_PER_DAY = 2 ** 20;
const DOZENAL_TICKS_PER_DAY = 12 ** 5;

function millisecondsInDay(date) {
  return date.getHours() * 3_600_000 +
    date.getMinutes() * 60_000 +
    date.getSeconds() * 1_000 +
    date.getMilliseconds();
}

function millisecondsUntilNextMicroday(date) {
  const tenthsInDay = millisecondsInDay(date) * 10;
  return (TENTHS_OF_MS_PER_MICRODAY - tenthsInDay % TENTHS_OF_MS_PER_MICRODAY) / 10;
}

/**
 * Convert a JavaScript Date to the decimal calendar representation.
 *
 * Decimal day structure (all base-10, no special cases):
 *   1 day       = 1 000 000 microdays
 *   1 deciday   =   100 000 microdays  (10 per day)
 *   1 milliday  =     1 000 microdays  (100 per deciday)
 *   1 microday  =        86.4 ms       (1000 per milliday)
 *
 * Format: yyyy-ddd.hmmsss
 *   yyyy  – calendar year  (unchanged)
 *   ddd   – day of year    (000 – 365, January 1st = 000)
 *   h     – deciday        (0 – 9)
 *   mm    – milliday       (00 – 99)
 *   sss   – microday       (000 – 999)
 *
 * @param {Date} date
 * @returns {{
 *   year: number,
 *   dayOfYear: number,
 *   deciday: number,
 *   milliday: number,
 *   microday: number,
 *   formatted: string
 * }}
 */
function toDecimalDate(date) {
  const year  = date.getFullYear();
  const month = date.getMonth();   // 0-indexed
  const day   = date.getDate();    // 1-indexed

  // Compute day-of-year from calendar fields — immune to DST shifts.
  // Timestamp arithmetic (date - Jan1) loses an hour across a DST boundary.
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const monthDays = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let dayOfYear = day - 1;  // Jan 1 → 0
  for (let m = 0; m < month; m++) dayOfYear += monthDays[m];

  // ms within the current day from local time fields — also DST-safe.
  const totalMicrodays = Math.floor(millisecondsInDay(date) * 10 / TENTHS_OF_MS_PER_MICRODAY);

  const deciday  = Math.floor(totalMicrodays / 100_000);           // 0-9
  const milliday = Math.floor((totalMicrodays % 100_000) / 1_000); // 0-99
  const microday = totalMicrodays % 1_000;                          // 0-999

  const formatted =
    String(year).padStart(4, '0') + '-' +
    String(dayOfYear).padStart(3, '0') + '.' +
    String(deciday) +
    String(milliday).padStart(2, '0') +
    String(microday).padStart(3, '0');

  return { year, dayOfYear, deciday, milliday, microday, formatted };
}

/**
 * Convert a decimal date object back to an approximate Gregorian Date.
 * Useful for round-trip verification.
 *
 * @param {number} year
 * @param {number} dayOfYear  – 0-indexed
 * @param {number} deciday    – 0-9
 * @param {number} milliday   – 0-99
 * @param {number} microday   – 0-999
 * @returns {Date}
 */
function fromDecimalDate(year, dayOfYear, deciday, milliday, microday) {
  const totalMicrodays = deciday * 100_000 + milliday * 1_000 + microday;
  const msInDay        = totalMicrodays * TENTHS_OF_MS_PER_MICRODAY / 10;
  const startOfYear    = new Date(year, 0, 1);
  return new Date(startOfYear.getTime() + dayOfYear * 86_400_000 + msInDay);
}

const el = id => document.getElementById(id);

function standardTime(date, radix = 10, widths = [2, 2, 2]) {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  const milliseconds = millisecondsInDay(date);
  return {
    hours,
    minutes,
    seconds,
    milliseconds,
    fields: [hours, minutes, seconds].map((value, index) =>
      value.toString(radix).toUpperCase().padStart(widths[index], '0')),
    progress: [hours / 24, minutes / 60, seconds / 60],
    hands: [milliseconds / 86_400_000, (milliseconds % 3_600_000) / 3_600_000, (milliseconds % 60_000) / 60_000]
  };
}

function binaryDayTime(date, radix) {
  const ticks = Math.floor(millisecondsInDay(date) * BINARY_TICKS_PER_DAY / 86_400_000);
  const divisions = Math.floor(ticks / 65_536);
  const subdivisions = Math.floor(ticks / 256) % 256;
  const fineTicks = ticks % 256;
  const digits = ticks.toString(radix).toUpperCase().padStart(radix === 2 ? 20 : 5, '0');
  const groupLengths = radix === 2 ? [4, 8, 8] : [1, 2, 2];
  const groupNames = radix === 2
    ? ['binary-hour', 'binary-minute', 'binary-second']
    : ['hex-hour', 'hex-minute', 'hex-second'];
  let offset = 0;
  const groups = groupNames.map((name, index) => {
    const value = digits.slice(offset, offset + groupLengths[index]);
    offset += groupLengths[index];
    return { name, value };
  });
  const prefix = radix === 2 ? '0b' : '0x';
  const value = prefix + digits;
  return {
    fields: [value, '', ''],
    singleValue: value,
    prefix,
    groups,
    progress: [divisions / 16, subdivisions / 256, fineTicks / 256],
    hands: [ticks / BINARY_TICKS_PER_DAY, (ticks % 65_536) / 65_536, fineTicks / 256]
  };
}

function formatDozenal(value) {
  return value.toString(12).replace(/[ab]/g, digit => digit === 'a' ? 'X' : 'Ɛ');
}

function dozenalDayTime(date) {
  const ticks = Math.floor(millisecondsInDay(date) * DOZENAL_TICKS_PER_DAY / 86_400_000);
  const hour = Math.floor(ticks / 12 ** 4);
  const minute = Math.floor(ticks / 12 ** 2) % 12 ** 2;
  const second = ticks % 12 ** 2;
  const digits = formatDozenal(ticks).padStart(5, '0');
  const value = '0z' + digits;
  return {
    fields: [value, '', ''],
    singleValue: value,
    prefix: '0z',
    groups: [
      { name: 'dozenal-hour', value: digits.slice(0, 1) },
      { name: 'dozenal-minute', value: digits.slice(1, 3) },
      { name: 'dozenal-second', value: digits.slice(3) }
    ],
    progress: [hour / 12, minute / 144, second / 144],
    hands: [ticks / DOZENAL_TICKS_PER_DAY, (ticks % 12 ** 4) / 12 ** 4, second / 144]
  };
}

function renderSingleTime(target, time) {
  const prefix = document.createElement('span');
  prefix.className = 'seg-prefix';
  prefix.textContent = time.prefix;
  target.replaceChildren(prefix);
  for (const group of time.groups) {
    const span = document.createElement('span');
    span.className = 'seg-' + group.name;
    span.textContent = group.value;
    span.title = group.name;
    target.appendChild(span);
  }
}

const timeVariants = {
  decimal: {
    label: 'Decimal day',
    format: 'yyyy-ddd.h:mm:sss',
    units: ['Deciday', 'Milliday', 'Microday'],
    tips: ['One tenth of a day (2 h 24 min)', 'One thousandth of a day (1 min 26.4 s)', 'One millionth of a day (86.4 ms)'],
    bars: ['Decidays / Day', 'Millidays / Deciday', 'Microdays / Milliday'],
    ticks: 100,
    majorEvery: 10,
    fontSize: 13,
    showDecimalLegend: true,
    note: '1 deciday ≈ 2.4 h, 1 milliday ≈ 1.4 min, 1 microday ≈ 86.4 ms',
    referenceUnits: [
      ['1 deciday', '2 h 24 min', '10', 0],
      ['10 millidays', '14 min 24 s', '100', 1],
      ['1 milliday', '86.4 s', '1,000', 1],
      ['100 microdays', '8.64 s', '10,000', 2],
      ['10 microdays', '864 ms', '100,000', 2],
      ['1 microday', '86.4 ms', '1,000,000', 2]
    ],
    read(date, decimal) {
      const { deciday, milliday, microday } = decimal;
      const total = deciday * 100_000 + milliday * 1_000 + microday;
      return {
        fields: [String(deciday), String(milliday).padStart(2, '0'), String(microday).padStart(3, '0')],
        progress: [deciday / 10, milliday / 100, microday / 1000],
        hands: [total / 1_000_000, (milliday * 1000 + microday) / 100_000, microday / 1000]
      };
    }
  },
  standard: {
    label: '24h',
    format: 'yyyy-ddd.HH:mm:ss',
    units: ['Hour', 'Minute', 'Second'],
    tips: ['One twenty-fourth of a day', 'One sixtieth of an hour', 'One sixtieth of a minute'],
    bars: ['Hours / Day', 'Minutes / Hour', 'Seconds / Minute'],
    ticks: 60,
    majorEvery: 5,
    labelEvery: 2.5,
    fontSize: 9,
    showDecimalLegend: false,
    note: '24 hours per day',
    referenceUnits: [
      ['Hour', '1 h', '24'],
      ['Minute', '1 min', '1,440'],
      ['Second', '1 s', '86,400']
    ],
    read: date => standardTime(date)
  },
  twelveHour: {
    label: '12h',
    format: 'yyyy-ddd.hh:mm:ss AM/PM',
    units: ['Hour (12-hour)', 'Minute', 'Second'],
    tips: ['Hour from 1 to 12, with AM or PM', 'One sixtieth of an hour', 'One sixtieth of a minute'],
    bars: ['Hours / Half-day', 'Minutes / Hour', 'Seconds / Minute'],
    ticks: 60,
    majorEvery: 5,
    fontSize: 10,
    tickLabel: value => String(value || 12),
    showDecimalLegend: false,
    note: '12-hour time with AM and PM',
    referenceUnits: [
      ['Hour (12h field)', '1 h', '12 per cycle; 2 cycles/day'],
      ['Minute', '1 min', '1,440'],
      ['Second', '1 s', '86,400']
    ],
    read(date) {
      const time = standardTime(date);
      const hour = time.hours % 12 || 12;
      return {
        ...time,
        fields: [hour, time.minutes, time.seconds].map(value => String(value).padStart(2, '0')),
        meridiem: time.hours < 12 ? 'AM' : 'PM',
        progress: [(time.hours % 12) / 12, time.progress[1], time.progress[2]],
        hands: [(time.milliseconds % 43_200_000) / 43_200_000, time.hands[1], time.hands[2]]
      };
    }
  },
  binary: {
    label: '24h binary',
    format: 'yyyy-ddd.HHHHH:MMMMMM:SSSSSS (base 2)',
    units: ['Hour (5-bit)', 'Minute (6-bit)', 'Second (6-bit)'],
    tips: ['24-hour value in five bits', 'Minute value in six bits', 'Second value in six bits'],
    bars: ['Hour bits / Day', 'Minute bits / Hour', 'Second bits / Minute'],
    ticks: 60,
    majorEvery: 5,
    labelEvery: 2.5,
    fontSize: 6,
    tickLabel: value => value.toString(2),
    showDecimalLegend: false,
    note: 'Same 24-hour, 60-minute, 60-second divisions as standard time, written in base 2',
    referenceUnits: [
      ['Hour (5-bit)', '1 h', '24 values (00000–10111)'],
      ['Minute (6-bit)', '1 min', '60 values (000000–111011)'],
      ['Second (6-bit)', '1 s', '60 values (000000–111011)']
    ],
    read: date => standardTime(date, 2, [5, 6, 6])
  },
  hexadecimal: {
    label: '24h hex',
    format: 'yyyy-ddd.HH:MM:SS (base 16)',
    units: ['Hour (hex)', 'Minute (hex)', 'Second (hex)'],
    tips: ['24-hour value in base 16', 'Minute value in base 16', 'Second value in base 16'],
    bars: ['Hours / Day (hex)', 'Minutes / Hour (hex)', 'Seconds / Minute (hex)'],
    ticks: 60,
    majorEvery: 5,
    labelEvery: 2.5,
    fontSize: 9,
    tickLabel: value => value.toString(16).toUpperCase(),
    showDecimalLegend: false,
    note: 'Same 24-hour, 60-minute, 60-second divisions as standard time, written in base 16',
    referenceUnits: [
      ['Hour (hex)', '1 h', '24 values (00–17)'],
      ['Minute (hex)', '1 min', '60 values (00–3B)'],
      ['Second (hex)', '1 s', '60 values (00–3B)']
    ],
    read: date => standardTime(date, 16)
  },
  binaryDay: {
    label: 'Binary day',
    format: 'yyyy-ddd.0bxxxxxxxxxxxxxxxxxxxx',
    units: ['binary-hour', 'binary-minute', 'binary-second'],
    tips: [
      'One binary-hour is one of 16 equal day divisions (90 minutes)',
      'One binary-minute is one of 256 subdivisions per binary-hour (about 21.1 seconds)',
      'One binary-second is one of 256 ticks per binary-minute (about 82.4 milliseconds)'
    ],
    bars: ['Binary-hours / Day', 'Binary-minutes / Binary-hour', 'Binary-seconds / Binary-minute'],
    ticks: 256,
    majorEvery: 16,
    fontSize: 7,
    tickLabel: value => value.toString(2).padStart(4, '0'),
    showDecimalLegend: false,
    singleNumber: true,
    singleUnit: '20-bit day ticks',
    note: 'One 20-bit integer per day: 2^20 ticks, about 82.4 ms per tick',
    referenceUnits: [
      ['binary-hour', '90 min', '16', 0],
      ['high 4-bit minute', '5 min 37.5 s', '256', 1],
      ['low 4-bit minute', '21.1 s', '4,096', 1],
      ['high 4-bit second', '≈ 1.318 s', '65,536', 2],
      ['low 4-bit second', '82.4 ms', '1,048,576', 2]
    ],
    read: date => binaryDayTime(date, 2)
  },
  hexadecimalDay: {
    label: 'Hex day',
    format: 'yyyy-ddd.0x00000',
    units: ['hex-hour', 'hex-minute', 'hex-second'],
    tips: [
      'One hex-hour is one of 16 equal day divisions (90 minutes)',
      'One hex-minute is one of 256 subdivisions per hex-hour (about 21.1 seconds)',
      'One hex-second is one of 256 ticks per hex-minute (about 82.4 milliseconds)'
    ],
    bars: ['Hex-hours / Day', 'Hex-minutes / Hex-hour', 'Hex-seconds / Hex-minute'],
    ticks: 256,
    majorEvery: 16,
    fontSize: 9,
    tickLabel: value => value.toString(16).toUpperCase(),
    showDecimalLegend: false,
    singleNumber: true,
    singleUnit: '20-bit day ticks',
    note: 'One 20-bit integer per day: 2^20 ticks, about 82.4 ms per tick',
    referenceUnits: [
      ['1 hex-hour', '90 min', '16', 0],
      ['10 hex-minutes', '5 min 37.5 s', '256', 1],
      ['1 hex-minute', '21.1 s', '4,096', 1],
      ['10 hex-seconds', '≈ 1.318 s', '65,536', 2],
      ['1 hex-second', '82.4 ms', '1,048,576', 2]
    ],
    read: date => binaryDayTime(date, 16)
  },
  dozenalDay: {
    label: 'Dozenal day',
    format: 'yyyy-ddd.0zXXXXX (base 12)',
    units: ['dozenal-hour', 'dozenal-minute', 'dozenal-second'],
    tips: [
      'One dozenal-hour is one of 12 equal day divisions (2 hours)',
      'One dozenal-minute is one of 144 subdivisions per dozenal-hour (50 seconds)',
      'One dozenal-second is one of 144 ticks per dozenal-minute (about 347.2 milliseconds)'
    ],
    bars: ['Dozenal hours / Day', 'Dozenal minutes / Hour', 'Dozenal seconds / Minute'],
    ticks: 144,
    majorEvery: 12,
    fontSize: 9,
    tickLabel: value => formatDozenal(value),
    showDecimalLegend: false,
    singleNumber: true,
    singleUnit: '12^5 day ticks',
    note: 'One base-12 integer per day: 12^5 ticks, about 347.2 ms per tick. X = 10 and Ɛ = 11.',
    referenceUnits: [
      ['1 dozenal-hour', '2 h', '12', 0],
      ['10 dozenal-minutes', '10 min', '144', 1],
      ['1 dozenal-minute', '50 s', '1,728', 1],
      ['10 dozenal-seconds', '≈ 4.167 s', '20,736', 2],
      ['1 dozenal-second', '347.2 ms', '248,832', 2]
    ],
    read: date => dozenalDayTime(date)
  }
};

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const calendarVariants = {
  gregorian: {
    label: 'Gregorian',
    weekLength: 7,
    weekdays: WEEKDAYS,
    weekend: [5, 6],
    description: 'Gregorian months and ISO weeks. Months, days, and weeks start at 1.'
  },
  seven: {
    label: '7-day / 28-day',
    weekLength: 7,
    weeksPerMonth: 4,
    weekdays: WEEKDAYS,
    weekend: [5, 6],
    description: '13 months of 28 days, then a remainder month. Months start at 1; days and weeks start at 0. Week 0 starts on January 1, which is Monday in this calendar.'
  },
  six: {
    label: '6-day / 30-day',
    weekLength: 6,
    weeksPerMonth: 5,
    weekdays: WEEKDAYS.slice(1),
    weekend: [4, 5],
    description: '12 months of 30 days, then a remainder month. The last two days of each week are weekends. Months start at 1; days and weeks start at 0. Week 0 starts on January 1, which is Tuesday in this calendar.'
  },
  five: {
    label: '5-day / 30-day',
    weekLength: 5,
    weeksPerMonth: 6,
    weekdays: ['Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    weekend: [3, 4],
    description: '12 months of 30 days, then a remainder month. Weeks start on Wednesday, and Saturday and Sunday are weekends. Months start at 1; days and weeks start at 0. Week 0 starts on January 1.'
  },
  ten: {
    label: '10-day / 30-day',
    weekLength: 10,
    weeksPerMonth: 3,
    weekend: [3, 7, 8, 9],
    description: '12 months of 30 days, then a remainder month. Months start at 1; days and weeks start at 0. Week 0 starts on January 1.'
  }
};

let selectedTime = 'decimal';
let selectedCalendar = 'ten';
let calendarKey = '';
let highlightedDay = -1;
let lastConvertedDate = null;

function localDate(year, month, day) {
  const date = new Date(0);
  date.setFullYear(year, month, day);
  date.setHours(0, 0, 0, 0);
  return date;
}

function isoWeek(date) {
  const thursday = new Date(0);
  thursday.setUTCHours(0, 0, 0, 0);
  thursday.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = (thursday.getUTCDay() + 6) % 7;
  thursday.setUTCDate(thursday.getUTCDate() + 3 - weekday);
  const weekYear = thursday.getUTCFullYear();
  const firstDay = new Date(0);
  firstDay.setUTCHours(0, 0, 0, 0);
  firstDay.setUTCFullYear(weekYear, 0, 1);
  return { week: Math.floor((thursday - firstDay) / 604_800_000) + 1, weekday: weekday + 1, weekYear };
}

function calendarDate(date, decimal, variant) {
  if (variant === calendarVariants.gregorian) {
    return { month: date.getMonth() + 1, day: date.getDate(), ...isoWeek(date) };
  }
  const monthLength = variant.weekLength * variant.weeksPerMonth;
  return {
    month: Math.floor(decimal.dayOfYear / monthLength) + 1,
    day: decimal.dayOfYear % monthLength,
    week: Math.floor(decimal.dayOfYear / variant.weekLength),
    weekday: decimal.dayOfYear % variant.weekLength
  };
}

function renderDates(date, decimal, displayType) {
  const calendar = calendarDate(date, decimal, calendarVariants[selectedCalendar]);
  const time = timeVariants[selectedTime].read(date, decimal);
  const values = {
    year: String(decimal.year).padStart(4, '0'),
    day: String(decimal.dayOfYear).padStart(3, '0'),
    month: String(calendar.month).padStart(2, '0'),
    dom: String(calendar.day).padStart(2, '0'),
    h: time.fields[0],
    mm: time.fields[1],
    sss: time.fields[2],
    meridiem: time.meridiem ?? '',
    'single-time': time.singleValue ?? ''
  };
  const targets = displayType === 'live'
    ? [['d', ['year', 'day', 'h', 'mm', 'sss', 'meridiem', 'single-time']], ['dm', ['year', 'month', 'dom']]]
    : [
        ['cr', ['year', 'day', 'h', 'mm', 'sss', 'meridiem', 'single-time']],
        ['cv', ['year', 'day', 'h', 'mm', 'sss']],
        ['cm', ['year', 'month', 'dom', 'h', 'mm', 'sss', 'meridiem', 'single-time']],
        ['cvm', ['year', 'month', 'dom', 'h', 'mm']]
      ];
  for (const [prefix, fields] of targets) {
    for (const field of fields) {
      el(prefix + '-' + field).textContent = values[field];
    }
  }
  if (time.groups) {
    const singleTargets = displayType === 'live'
      ? ['d-single-time']
      : ['cr-single-time', 'cm-single-time', 'cv-h', 'cvm-h'];
    for (const id of singleTargets) {
      renderSingleTime(el(id), time);
    }
  }
}

function daysInYear(year) {
  return ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365;
}

function setBar(id, pct) {
  el('p-' + id).style.width  = (pct * 100).toFixed(2) + '%';
  el('pp-' + id).textContent = (pct * 100).toFixed(1) + '%';
}

function updateProgress(decimal, time) {
  setBar('year', decimal.dayOfYear / daysInYear(decimal.year));
  setBar('day', (decimal.deciday * 100_000 + decimal.milliday * 1_000 + decimal.microday) / 1_000_000);
  for (const [index, id] of ['h', 'mm', 'sss'].entries()) {
    setBar(id, time.progress[index]);
  }
}

function updateCalendar(date, decimal) {
  const key = selectedCalendar + '-' + decimal.year;
  if (calendarKey !== key) {
    initCalendar(decimal.year);
    calendarKey = key;
    highlightedDay = -1;
  }
  if (highlightedDay === decimal.dayOfYear) return;

  const container = el('cal-months-grid');
  container.querySelector('.today')?.classList.remove('today');
  container.querySelector('.current-month')?.classList.remove('current-month');
  const current = calendarDate(date, decimal, calendarVariants[selectedCalendar]);
  container.querySelector(`[data-day-of-year="${decimal.dayOfYear}"]`).classList.add('today');
  container.querySelector(`[data-month="${current.month}"]`).classList.add('current-month');
  const weekYear = current.weekYear !== undefined && current.weekYear !== decimal.year
    ? ` (week year ${current.weekYear})`
    : '';
  const weekdayIndex = selectedCalendar === 'gregorian' ? current.weekday - 1 : current.weekday;
  const weekdayName = calendarVariants[selectedCalendar].weekdays?.[weekdayIndex];
  el('calendar-summary').textContent =
    `Month ${current.month} · Day ${current.day} · Week ${current.week}${weekYear} · Day of week ${current.weekday}` +
    (weekdayName ? ` (${weekdayName})` : '');
  highlightedDay = decimal.dayOfYear;
}

function updateAnalogClock(time) {
  for (const [index, id] of ['deciday', 'milliday', 'microday'].entries()) {
    el('hand-' + id).setAttribute('transform', `rotate(${(time.hands[index] * 360).toFixed(4)})`);
  }
}

function renderClock(now) {
  const decimal = toDecimalDate(now);
  const time = timeVariants[selectedTime].read(now, decimal);
  renderDates(now, decimal, 'live');
  updateProgress(decimal, time);
  updateCalendar(now, decimal);
  updateAnalogClock(time);
  el('real-time').textContent = now.toLocaleTimeString([], {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
}

function update() {
  const now = new Date();
  renderClock(now);
  setTimeout(update, millisecondsUntilNextMicroday(now));
}

const HOLIDAY_DAYS_2026 = new Set([
  0, 5, 96, 97, 98, 99, 120, 137, 147, 156, 166, 167, 303, 357, 358, 359, 364
]);
const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function initCalendar(year) {
  const container = el('cal-months-grid');
  const variant = calendarVariants[selectedCalendar];
  const gregorian = selectedCalendar === 'gregorian';
  const totalDays = daysInYear(year);
  const leapYear = totalDays === 366;
  const monthLength = variant.weekLength * variant.weeksPerMonth;
  const fullMonths = gregorian ? 12 : Math.floor(totalDays / monthLength);
  const totalMonths = gregorian ? 12 : fullMonths + 1;
  let firstDay = 0;
  container.replaceChildren();
  el('calendar-description').textContent = variant.description;

  for (let month = 0; month < totalMonths; month++) {
    const remainder = !gregorian && month === fullMonths;
    const length = gregorian
      ? [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month]
      : remainder ? totalDays - firstDay : monthLength;
    const hasPlaceholder = !leapYear && (gregorian ? month === 1 : remainder);
    const displayLength = length + Number(hasPlaceholder);
    const offset = gregorian ? (localDate(year, month, 1).getDay() + 6) % 7 : 0;
    const block = document.createElement('div');
    block.className = 'cal-month-block';
    block.dataset.month = String(month + 1);
    const caption = document.createElement('span');
    caption.className = 'cal-caption';
    caption.textContent = gregorian
      ? `${String(month + 1).padStart(2, '0')} · ${GREGORIAN_MONTHS[month]}`
      : `Month ${String(month + 1).padStart(2, '0')}${remainder ? ` · remainder (${length} ${length === 1 ? 'day' : 'days'})` : ''}`;
    block.appendChild(caption);

    const grid = document.createElement('div');
    grid.className = 'cal-grid';
    grid.style.setProperty('--week-length', variant.weekLength);
    grid.appendChild(document.createElement('span'));
    for (let col = 0; col < variant.weekLength; col++) {
      const header = document.createElement('span');
      header.className = 'cal-dh';
      if (variant.weekend.includes(col)) header.classList.add('weekend-hdr');
      const weekday = variant.weekdays?.[col];
      header.textContent = weekday ? weekday.slice(0, 3) : String.fromCharCode(65 + col);
      if (weekday) {
        header.title = weekday;
        header.setAttribute('aria-label', weekday);
      }
      grid.appendChild(header);
    }

    const rows = Math.ceil((offset + displayLength) / variant.weekLength);
    for (let row = 0; row < rows; row++) {
      const weekLabel = document.createElement('span');
      weekLabel.className = 'cal-rl';
      const firstInRow = Math.max(0, row * variant.weekLength - offset);
      const week = gregorian
        ? isoWeek(localDate(year, month, firstInRow + 1)).week
        : Math.floor((firstDay + firstInRow) / variant.weekLength);
      weekLabel.textContent = 'Week ' + week;
      grid.appendChild(weekLabel);
      for (let col = 0; col < variant.weekLength; col++) {
        const index = row * variant.weekLength + col - offset;
        const cell = document.createElement('span');
        cell.className = 'cal-cell';
        if (index < 0 || index >= displayLength) {
          cell.classList.add('cal-empty');
        } else {
          const dayOfYear = firstDay + index;
          const placeholder = hasPlaceholder && index === length;
          if (placeholder) {
            cell.classList.add('cal-leap', 'cal-placeholder');
            cell.setAttribute('role', 'img');
            cell.setAttribute('aria-label', 'Leap day placeholder, not present this year');
            cell.title = 'Leap day is not present this year';
          } else {
            cell.dataset.dayOfYear = String(dayOfYear);
            if (year === 2026 && HOLIDAY_DAYS_2026.has(dayOfYear)) {
              cell.classList.add('holiday');
            }
            if (variant.weekend.includes(col) || (selectedCalendar === 'ten' && remainder)) {
              cell.classList.add('weekend');
            }
            if (leapYear && (gregorian ? month === 1 && index === 28 : dayOfYear === 365)) {
              cell.classList.add('cal-leap');
            }
          }
          const day = document.createElement('span');
          day.className = 'cal-dom';
          day.textContent = String(gregorian ? index + 1 : index);
          const ordinal = document.createElement('i');
          ordinal.className = 'cal-doy';
          ordinal.textContent = placeholder ? '—' : String(dayOfYear);
          cell.append(day, ordinal);
        }
        grid.appendChild(cell);
      }
    }
    block.appendChild(grid);
    container.appendChild(block);
    firstDay += length;
  }
}

function initAnalogClock() {
  const ns    = 'http://www.w3.org/2000/svg';
  const ticks = el('clock-ticks');
  const variant = timeVariants[selectedTime];
  const majorInnerR = 85;
  ticks.replaceChildren();
  for (let i = 0; i < variant.ticks; i++) {
    const angle   = i * 2 * Math.PI / variant.ticks;
    const isMajor = i % variant.majorEvery === 0;
    const outerR  = 101;
    const innerR  = isMajor ? majorInnerR : 93;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', (sin * outerR).toFixed(2));
    line.setAttribute('y1', (-cos * outerR).toFixed(2));
    line.setAttribute('x2', (sin * innerR).toFixed(2));
    line.setAttribute('y2', (-cos * innerR).toFixed(2));
    line.setAttribute('stroke', isMajor ? '#8899cc' : '#2c3f5a');
    line.setAttribute('stroke-width', isMajor ? '2.5' : '1');
    ticks.appendChild(line);
  }
  const labelCount = variant.ticks / (variant.labelEvery ?? variant.majorEvery);
  for (let i = 0; i < labelCount; i++) {
    const angle = i * 2 * Math.PI / labelCount;
    if (variant.labelEvery && i * variant.labelEvery % variant.majorEvery !== 0) {
      const width = 2.5;
      const length = 5;
      const x = Math.sin(angle) * majorInnerR;
      const y = -Math.cos(angle) * majorInnerR;
      const marker = document.createElementNS(ns, 'rect');
      marker.setAttribute('x', (x - width / 2).toFixed(2));
      marker.setAttribute('y', (y - length / 2).toFixed(2));
      marker.setAttribute('width', String(width));
      marker.setAttribute('height', String(length));
      marker.setAttribute('transform', `rotate(${i * 360 / labelCount} ${x.toFixed(2)} ${y.toFixed(2)})`);
      marker.setAttribute('fill', '#8899cc');
      ticks.appendChild(marker);
    }
    const lr = 73;
    const text = document.createElementNS(ns, 'text');
    text.setAttribute('x', (Math.sin(angle) * lr).toFixed(2));
    text.setAttribute('y', (-Math.cos(angle) * lr).toFixed(2));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('fill', '#9aafec');
    text.setAttribute('font-size', String(variant.fontSize));
    text.setAttribute('font-family', 'Courier New, monospace');
    text.setAttribute('font-weight', 'bold');
    text.textContent = variant.tickLabel ? variant.tickLabel(i) : String(i);
    ticks.appendChild(text);
  }
}

function updateTimeReference(variant) {
  el('time-reference-title').textContent = `Time Format Reference — ${variant.label}`;
  el('time-reference-description').textContent = variant.note;

  const units = el('time-unit-reference');
  units.replaceChildren();
  for (const [index, [name, duration, count, colorIndex = index]] of variant.referenceUnits.entries()) {
    const row = document.createElement('tr');
    for (const value of [name, duration, count]) {
      const cell = document.createElement('td');
      const span = document.createElement('span');
      span.className = 'seg-' + ['h', 'mm', 'sss'][colorIndex];
      span.textContent = value;
      cell.appendChild(span);
      row.appendChild(cell);
    }
    units.appendChild(row);
  }

  el('time-hourly-format-heading').textContent = variant.label;
  el('time-hourly-format-label').textContent = variant.label;
  const hourly = el('time-hourly-reference');
  hourly.replaceChildren();
  for (let hour = 0; hour < 24; hour++) {
    const date = new Date(2024, 0, 1, hour);
    const time = variant.read(date, toDecimalDate(date));
    const row = document.createElement('tr');
    const gregorian = document.createElement('td');
    gregorian.textContent = String(hour).padStart(2, '0') + ':00';
    const converted = document.createElement('td');
    converted.className = 'hi';
    if (time.groups) {
      renderSingleTime(converted, time);
    } else {
      for (const [index, field] of time.fields.entries()) {
        if (index) converted.appendChild(document.createTextNode(':'));
        const span = document.createElement('span');
        span.className = 'seg-' + ['h', 'mm', 'sss'][index];
        span.textContent = field;
        converted.appendChild(span);
      }
      if (time.meridiem) converted.appendChild(document.createTextNode(' ' + time.meridiem));
    }
    row.append(gregorian, converted);
    hourly.appendChild(row);
  }
}

function updateTimePresentation() {
  const variant = timeVariants[selectedTime];
  const singleNumber = Boolean(variant.singleNumber);
  const binaryNotation = selectedTime.startsWith('binary');
  el('time-format-label').textContent = variant.format;
  el('date-time-display').classList.toggle('binary-time', binaryNotation);
  el('cr-result-main').classList.toggle('binary-time', binaryNotation);
  el('cm-result-main').classList.toggle('binary-time', binaryNotation);
  for (const [regularId, singleId] of [
    ['d-multi-time', 'd-single-time'],
    ['cr-multi-time', 'cr-single-time'],
    ['cm-multi-time', 'cm-single-time']
  ]) {
    el(regularId).hidden = singleNumber;
    el(singleId).hidden = !singleNumber;
  }
  el('cv-grid').classList.toggle('single-number', singleNumber);
  el('cvm-grid').classList.toggle('single-number', singleNumber);
  el('cv-mm-cell').hidden = singleNumber;
  el('cv-sss-cell').hidden = singleNumber;
  el('cvm-mm-cell').hidden = singleNumber;
  el('clock-label').textContent = variant.label + ' Analog Clock';
  el('time-reference-note').textContent = variant.note;
  updateTimeReference(variant);
  el('decimal-legend').hidden = !variant.showDecimalLegend;
  for (const [index, id] of ['h', 'mm', 'sss'].entries()) {
    const title = document.createElement('strong');
    title.textContent = variant.units[index];
    el('time-tip-' + id).replaceChildren(title, document.createTextNode(variant.tips[index]));
    el('legend-' + id).textContent = '— ' + variant.units[index];
    el('bar-label-' + id).textContent = variant.bars[index];
    el('cv-' + id + '-label').textContent = variant.units[index];
    if (id !== 'sss') el('cvm-' + id + '-label').textContent = variant.units[index];
  }
  if (singleNumber) {
    el('cv-h-label').textContent = variant.singleUnit;
    el('cvm-h-label').textContent = variant.singleUnit;
  }
  initAnalogClock();
}

function initVariantSelector(containerId, variants, selected, onSelect) {
  const container = el(containerId);
  for (const [id, variant] of Object.entries(variants)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = variant.label;
    button.setAttribute('aria-pressed', String(id === selected));
    button.addEventListener('click', () => {
      for (const other of container.querySelectorAll('button')) {
        other.setAttribute('aria-pressed', String(other === button));
      }
      onSelect(id);
    });
    container.appendChild(button);
  }
}

function initTimeVariantSelector(containerId, selected, onSelect) {
  const container = el(containerId);
  const rows = [
    { label: 'Day-based time formats', variants: ['decimal', 'dozenalDay', 'hexadecimalDay', 'binaryDay'] },
    { label: 'Clock time formats', variants: ['standard', 'twelveHour', 'hexadecimal', 'binary'] }
  ];
  for (const { label, variants } of rows) {
    const row = document.createElement('div');
    row.className = 'time-variant-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    for (const id of variants) {
      const variant = timeVariants[id];
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = variant.label;
      button.setAttribute('aria-pressed', String(id === selected));
      button.addEventListener('click', () => {
        for (const other of container.querySelectorAll('button')) {
          other.setAttribute('aria-pressed', String(other === button));
        }
        onSelect(id);
      });
      row.appendChild(button);
    }
    container.appendChild(row);
  }
}

function refreshDisplays() {
  renderClock(new Date());
  if (el('conv-result').classList.contains('visible')) {
    renderDates(lastConvertedDate, toDecimalDate(lastConvertedDate), 'converted');
  }
}

function convert() {
  const val = el('conv-input').value;
  const resultEl = el('conv-result');
  const errorEl  = el('conv-error');
  errorEl.classList.remove('visible');
  resultEl.classList.remove('visible');

  const parts = val.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!parts) {
    errorEl.classList.add('visible');
    return;
  }
  const date = localDate(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  date.setHours(Number(parts[4]), Number(parts[5]), Number(parts[6] ?? 0));
  if (isNaN(date.getTime())) {
    errorEl.classList.add('visible');
    return;
  }

  lastConvertedDate = date;
  renderDates(date, toDecimalDate(date), 'converted');
  resultEl.classList.add('visible');
}

function initConverter() {
  const inputEl = el('conv-input');
  const now = new Date();
  const pad = (n, w) => String(n).padStart(w, '0');
  inputEl.value =
    now.getFullYear() + '-' +
    pad(now.getMonth() + 1, 2) + '-' +
    pad(now.getDate(), 2) + 'T' +
    pad(now.getHours(), 2) + ':' +
    pad(now.getMinutes(), 2) + ':' +
    pad(now.getSeconds(), 2);

  el('conv-btn').addEventListener('click', convert);
  inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') convert(); });

  convert();
}

initTimeVariantSelector('time-variants', selectedTime, id => {
  selectedTime = id;
  updateTimePresentation();
  refreshDisplays();
});
initVariantSelector('calendar-variants', calendarVariants, selectedCalendar, id => {
  selectedCalendar = id;
  refreshDisplays();
});
updateTimePresentation();
initConverter();
update();