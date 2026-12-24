// 標識の絵。24×24、currentColor で描きます（このリポジトリのために作成）。
const s = (d, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
export const ICONS = {
  car: s('<path d="M5 11l1.6-4.4A2 2 0 0 1 8.5 5.300h7a2 2 0 0 1 1.900 1.300L19 11" /><path d="M4 11h16a1 1 0 0 1 1 1v5H3v-5a1 1 0 0 1 1-1z" fill="currentColor"/><path d="M5.500 17v2M18.500 17v2" stroke-width="3"/><path d="M6.500 14h1.500M16 14h1.500" stroke="var(--sign, #fff)"/>'),
  eye: s('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  narrow: s('<path d="M4.500 21v-5l4-5V3M19.500 21v-5l-4-5V3" stroke-width="3"/><path d="M12 20v-3M12 13v-2M12 7V5"/>'),
  moon: s('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" fill="currentColor"/>'),
  snow: s('<path d="M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9"/><path d="M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500M4 11l3.300-1-.8-3.400M20 13l-3.300 1 .8 3.400M4 13l3.300 1-.8 3.400M20 11l-3.300-1 .8-3.400" stroke-width="1.600"/>'),
  deer: s('<path d="M8.500 11.500C8.500 9.800 10 9 12 9s3.500.8 3.500 2.500c0 2-.9 3.300-1.300 5.300-.3 1.700-.9 3.200-2.200 3.200s-1.900-1.500-2.200-3.200c-.4-2-1.300-3.300-1.300-5.300z" fill="currentColor"/><path d="M8.600 10.800L4.500 10.200c.3 1.800 1.900 3 4.300 2.700M15.400 10.800l4.100-.6c-.3 1.800-1.900 3-4.300 2.700" fill="currentColor" stroke-width="1.400"/><path d="M10 9L8 6 7.500 2.500M8 6L4.800 5.500M14 9l2-3 .5-3.500M16 6l3.200-.5" stroke-width="1.800"/>'),
  people: s('<circle cx="8.500" cy="6" r="2.800" fill="currentColor"/><path d="M4 20v-6a3.500 3.500 0 0 1 3.500-3.500h2A3.500 3.500 0 0 1 13 14v6" fill="currentColor"/><circle cx="17.200" cy="10.500" r="2" fill="currentColor"/><path d="M15.500 20v-3.500a1.700 1.700 0 0 1 3.400 0V20" fill="currentColor"/>'),
  aed: s('<path d="M12 20S3.500 15 3.500 9.200A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 8.500 2.700C20.500 15 12 20 12 20z" fill="currentColor"/><path d="M13 7.500L10 12.300h4L11 17" stroke="var(--sign, #fff)" stroke-width="1.800"/>'),
  exit: s('<circle cx="13.500" cy="4.500" r="2" fill="currentColor"/><path d="M8 11.500l2.500-3 3.500.8-1.800 5 3 2.700.3 4M12.200 14.300L10 18l-4 .5M14 9.300l1.500 2.500 3 .4" stroke-width="2.400"/>'),
  map: s('<path d="M3 6.500l6-2.500 6 2.500 6-2.500v13.500L15 20l-6-2.500L3 20z"/><path d="M9 4v13.500M15 6.500V20"/>'),
  list: s('<path d="M9 6h12M9 12h12M9 18h12" /><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3.500"/>'),
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.300 4h17.400a1.300 1.300 0 0 1 1.100 2l-8.700 14.300a1.300 1.300 0 0 1-2.200 0L2.200 6a1.300 1.300 0 0 1 1.100-2z" fill="currentColor"/><path d="M12 7v5.500M12 15.600v.1" stroke="var(--sign, #fff)" stroke-width="2.200" stroke-linecap="round"/></svg>',
  phone: s('<path d="M5 4h3.500l1.700 4.500-2.200 1.600a12 12 0 0 0 5.900 5.900l1.600-2.200L20 15.500V19a1.500 1.500 0 0 1-1.600 1.500C10.700 20 4 13.300 3.500 5.600A1.500 1.500 0 0 1 5 4z" fill="currentColor"/>'),
  send: s('<path d="M12 21s7-6.300 7-11.500A7 7 0 0 0 5 9.500C5 14.700 12 21 12 21z" fill="currentColor"/><circle cx="12" cy="9.500" r="2.500" fill="var(--sign, #fff)" stroke="none"/>'),
  here: s('<circle cx="12" cy="12" r="6.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.500" fill="currentColor"/>'),
  close: s('<path d="M5 5l14 14M19 5L5 19" stroke-width="2.600"/>'),
  info: s('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1" stroke-width="2.400"/>'),
};
