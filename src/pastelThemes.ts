import { AppPage } from './types';

export interface PastelTheme {
  name: string;
  pageBg: string;
  cardClass: string;
  softSurface: string;
  accentText: string;
  filledBox: string;
  emptyBox: string;
  emptyDot: string;
  keyClass: string;
  keyPawColor: string;
  actionKeyClass: string;
  primaryBtn: string;
  inputClass: string;
  dividerClass: string;
  // Doraemon-style single door palette
  doorFrameStyle: {
    frameBg: string;
    leafBg: string;
    panelBg: string;
    panelBorder: string;
    stepBg: string;
    glowColor: string;
  };
}

export const DEFAULT_PASTEL_THEME: PastelTheme = {
  name: 'ครีมพาสเทล',
  pageBg: 'bg-[#FFF9F2]',
  cardClass: 'bg-white border-[#EDD8C7]',
  softSurface: 'bg-[#FFF3E8]',
  accentText: 'text-[#D65A69]',
  filledBox: 'bg-[#FCE8EB] border-[#D65A69] text-[#D65A69]',
  emptyBox: 'bg-[#FFF9F2] border-[#E6D0BE] text-[#D6C1AF]',
  emptyDot: 'bg-[#DEC9B8]',
  keyClass:
    'bg-[#FFF9F2] border-[#EAD5C3] hover:bg-[#FFF0E2] hover:border-[#D98A36]',
  keyPawColor: 'text-[#EAD5C3]',
  actionKeyClass: 'bg-[#FFF3E8] border-[#EAD5C3] hover:bg-[#FFE8D6]',
  primaryBtn: 'bg-[#D65A69] hover:bg-[#C24A59] text-white',
  inputClass: 'bg-[#FFF9F2] border-[#E6D0BE] focus:border-[#D65A69]',
  dividerClass: 'border-[#F2E4D8]',
  doorFrameStyle: {
    frameBg: '#F9D8C8',
    leafBg: '#FFE7DC',
    panelBg: '#FFF7F3',
    panelBorder: '#EAB9A5',
    stepBg: '#F2C3AE',
    glowColor: '#FFF3E8',
  },
};

/**
 * 7 Distinct Pastel Themes & Door Colors for all 7 Login/PIN & Registration Screens
 */
export const PAGE_PASTEL_THEMES: Record<
  Exclude<AppPage, 'home'>,
  PastelTheme
> = {
  // 1. ประตูสีพาสเทลพีช (Pastel Peach Door)
  wakeup: {
    name: 'พาสเทลพีช',
    pageBg: 'bg-[#FFF4EC]',
    cardClass: 'bg-[#FFFDFB] border-[#F6C8AD]',
    softSurface: 'bg-[#FFE6D5]',
    accentText: 'text-[#C85A2B]',
    filledBox: 'bg-[#FFE6D5] border-[#E58A5E] text-[#C85A2B]',
    emptyBox: 'bg-[#FFF9F4] border-[#F4CEB7] text-[#E6B89D]',
    emptyDot: 'bg-[#EBBFA4]',
    keyClass:
      'bg-[#FFF9F4] border-[#F4CEB7] hover:bg-[#FFE6D5] hover:border-[#E58A5E]',
    keyPawColor: 'text-[#F1C5AA]',
    actionKeyClass: 'bg-[#FFEFE4] border-[#F4CEB7] hover:bg-[#FFE0CB]',
    primaryBtn: 'bg-[#E58A5E] hover:bg-[#D17549] text-white',
    inputClass: 'bg-[#FFF9F4] border-[#F4CEB7] focus:border-[#E58A5E]',
    dividerClass: 'border-[#F7DEC9]',
    doorFrameStyle: {
      frameBg: '#FBC7A6',
      leafBg: '#FFE0CB',
      panelBg: '#FFF7F1',
      panelBorder: '#EDA57B',
      stepBg: '#F3B48D',
      glowColor: '#FFEAD9',
    },
  },

  // 2. ประตูสีพาสเทลชมพูนม (Pastel Strawberry Pink Door - Classic Anywhere Door vibe)
  shopping: {
    name: 'พาสเทลชมพู',
    pageBg: 'bg-[#FDF1F5]',
    cardClass: 'bg-[#FFFCFD] border-[#F2C4D0]',
    softSurface: 'bg-[#FCE1E8]',
    accentText: 'text-[#BD4665]',
    filledBox: 'bg-[#FCE1E8] border-[#E5859D] text-[#BD4665]',
    emptyBox: 'bg-[#FFF8FA] border-[#F2CAD4] text-[#E6B2C0]',
    emptyDot: 'bg-[#EAB8C6]',
    keyClass:
      'bg-[#FFF8FA] border-[#F2CAD4] hover:bg-[#FCE1E8] hover:border-[#E5859D]',
    keyPawColor: 'text-[#EFC0CC]',
    actionKeyClass: 'bg-[#FCEBF0] border-[#F2CAD4] hover:bg-[#FADBE4]',
    primaryBtn: 'bg-[#E27A94] hover:bg-[#CD657F] text-white',
    inputClass: 'bg-[#FFF8FA] border-[#F2CAD4] focus:border-[#E5859D]',
    dividerClass: 'border-[#F6D9E1]',
    doorFrameStyle: {
      frameBg: '#F7B7C8',
      leafBg: '#FFD9E3',
      panelBg: '#FFF5F8',
      panelBorder: '#E796AC',
      stepBg: '#EEA1B6',
      glowColor: '#FFE6EE',
    },
  },

  // 3. ประตูสีพาสเทลม่วงลาเวนเดอร์ (Pastel Lavender Door)
  health: {
    name: 'พาสเทลม่วงลาเวนเดอร์',
    pageBg: 'bg-[#F5F1FD]',
    cardClass: 'bg-[#FDFCFE] border-[#D8C7F4]',
    softSurface: 'bg-[#EAE0FA]',
    accentText: 'text-[#6E49B3]',
    filledBox: 'bg-[#EAE0FA] border-[#A788DF] text-[#6E49B3]',
    emptyBox: 'bg-[#FAF8FF] border-[#DCD0F5] text-[#C5B3EB]',
    emptyDot: 'bg-[#CBBBE8]',
    keyClass:
      'bg-[#FAF8FF] border-[#DCD0F5] hover:bg-[#EAE0FA] hover:border-[#A788DF]',
    keyPawColor: 'text-[#D3C3F2]',
    actionKeyClass: 'bg-[#F0E8FC] border-[#DCD0F5] hover:bg-[#E4D7FA]',
    primaryBtn: 'bg-[#9A7AD4] hover:bg-[#8462C2] text-white',
    inputClass: 'bg-[#FAF8FF] border-[#DCD0F5] focus:border-[#A788DF]',
    dividerClass: 'border-[#E6DCF8]',
    doorFrameStyle: {
      frameBg: '#CEB8F2',
      leafBg: '#E6DAFB',
      panelBg: '#FAF7FF',
      panelBorder: '#B194E5',
      stepBg: '#BFA4EB',
      glowColor: '#EFE6FD',
    },
  },

  // 4. ประตูสีพาสเทลเขียวมินต์ (Pastel Mint Door)
  attendance: {
    name: 'พาสเทลเขียวมินต์',
    pageBg: 'bg-[#EEF9F4]',
    cardClass: 'bg-[#FBFEFD] border-[#B6E4D4]',
    softSurface: 'bg-[#D8F2E8]',
    accentText: 'text-[#287863]',
    filledBox: 'bg-[#D8F2E8] border-[#62B59E] text-[#287863]',
    emptyBox: 'bg-[#F6FCF9] border-[#C1E8DA] text-[#9ED4C2]',
    emptyDot: 'bg-[#A6D9C7]',
    keyClass:
      'bg-[#F6FCF9] border-[#C1E8DA] hover:bg-[#D8F2E8] hover:border-[#62B59E]',
    keyPawColor: 'text-[#B4E0D0]',
    actionKeyClass: 'bg-[#E3F5EE] border-[#C1E8DA] hover:bg-[#D1EFE3]',
    primaryBtn: 'bg-[#4EA58D] hover:bg-[#3B8F78] text-white',
    inputClass: 'bg-[#F6FCF9] border-[#C1E8DA] focus:border-[#62B59E]',
    dividerClass: 'border-[#D5EFE5]',
    doorFrameStyle: {
      frameBg: '#A4DEC9',
      leafBg: '#D1F3E6',
      panelBg: '#F4FCF9',
      panelBorder: '#79C7AD',
      stepBg: '#8FD0B9',
      glowColor: '#E1F7EE',
    },
  },

  // 5. ประตูสีพาสเทลฟ้า (Pastel Sky Blue Door)
  leave: {
    name: 'พาสเทลฟ้า',
    pageBg: 'bg-[#EEF7FE]',
    cardClass: 'bg-[#FCFEFF] border-[#BDDDF5]',
    softSurface: 'bg-[#DBEEFC]',
    accentText: 'text-[#2E6FA3]',
    filledBox: 'bg-[#DBEEFC] border-[#75B0E0] text-[#2E6FA3]',
    emptyBox: 'bg-[#F6FBFF] border-[#C6E2F7] text-[#A2CBEB]',
    emptyDot: 'bg-[#AAD0EE]',
    keyClass:
      'bg-[#F6FBFF] border-[#C6E2F7] hover:bg-[#DBEEFC] hover:border-[#75B0E0]',
    keyPawColor: 'text-[#BADBF4]',
    actionKeyClass: 'bg-[#E4F2FC] border-[#C6E2F7] hover:bg-[#D4EBFB]',
    primaryBtn: 'bg-[#68A8DC] hover:bg-[#5192C7] text-white',
    inputClass: 'bg-[#F6FBFF] border-[#C6E2F7] focus:border-[#75B0E0]',
    dividerClass: 'border-[#D6EAFA]',
    doorFrameStyle: {
      frameBg: '#A9D4F5',
      leafBg: '#D5EDFE',
      panelBg: '#F5FAFF',
      panelBorder: '#82BAE8',
      stepBg: '#92C5EE',
      glowColor: '#E3F2FE',
    },
  },

  // 6. ประตูสีพาสเทลเหลืองเลมอน (Pastel Butter Lemon Door - เช็คสถานะคนขับรถ & ตั้งค่า)
  driver: {
    name: 'พาสเทลเหลืองเลมอน',
    pageBg: 'bg-[#FEF9E8]',
    cardClass: 'bg-[#FFFEFA] border-[#EFE0AC]',
    softSurface: 'bg-[#FAF0C8]',
    accentText: 'text-[#8F6814]',
    filledBox: 'bg-[#FAF0C8] border-[#D9B14E] text-[#8F6814]',
    emptyBox: 'bg-[#FFFDF5] border-[#F0E2B4] text-[#DEC87D]',
    emptyDot: 'bg-[#E3CE87]',
    keyClass:
      'bg-[#FFFDF5] border-[#F0E2B4] hover:bg-[#FAF0C8] hover:border-[#D9B14E]',
    keyPawColor: 'text-[#EBD89E]',
    actionKeyClass: 'bg-[#FBF3D7] border-[#F0E2B4] hover:bg-[#F7EAC0]',
    primaryBtn: 'bg-[#D4A63B] hover:bg-[#BE9128] text-white',
    inputClass: 'bg-[#FFFDF5] border-[#F0E2B4] focus:border-[#D9B14E]',
    dividerClass: 'border-[#F3E7BE]',
    doorFrameStyle: {
      frameBg: '#F3DC89',
      leafBg: '#FCF1C2',
      panelBg: '#FFFDF4',
      panelBorder: '#E0BE58',
      stepBg: '#EAD072',
      glowColor: '#FDF6D8',
    },
  },

  // ตั้งค่าปุ่มคำสั่งเด็ก (Pastel Butter Lemon Door)
  settings: {
    name: 'พาสเทลเหลืองเลมอน',
    pageBg: 'bg-[#FEF9E8]',
    cardClass: 'bg-[#FFFEFA] border-[#EFE0AC]',
    softSurface: 'bg-[#FAF0C8]',
    accentText: 'text-[#8F6814]',
    filledBox: 'bg-[#FAF0C8] border-[#D9B14E] text-[#8F6814]',
    emptyBox: 'bg-[#FFFDF5] border-[#F0E2B4] text-[#DEC87D]',
    emptyDot: 'bg-[#E3CE87]',
    keyClass:
      'bg-[#FFFDF5] border-[#F0E2B4] hover:bg-[#FAF0C8] hover:border-[#D9B14E]',
    keyPawColor: 'text-[#EBD89E]',
    actionKeyClass: 'bg-[#FBF3D7] border-[#F0E2B4] hover:bg-[#F7EAC0]',
    primaryBtn: 'bg-[#D4A63B] hover:bg-[#BE9128] text-white',
    inputClass: 'bg-[#FFFDF5] border-[#F0E2B4] focus:border-[#D9B14E]',
    dividerClass: 'border-[#F3E7BE]',
    doorFrameStyle: {
      frameBg: '#F3DC89',
      leafBg: '#FCF1C2',
      panelBg: '#FFFDF4',
      panelBorder: '#E0BE58',
      stepBg: '#EAD072',
      glowColor: '#FDF6D8',
    },
  },

  // 7. ประตูสีพาสเทลคอรัล (Pastel Coral Blush Door)
  register: {
    name: 'พาสเทลคอรัล',
    pageBg: 'bg-[#FEF0EC]',
    cardClass: 'bg-[#FFFDFC] border-[#F4C7BC]',
    softSurface: 'bg-[#FDE0D9]',
    accentText: 'text-[#BA4D3D]',
    filledBox: 'bg-[#FDE0D9] border-[#E88C7E] text-[#BA4D3D]',
    emptyBox: 'bg-[#FFF8F6] border-[#F5CEC5] text-[#E5B0A4]',
    emptyDot: 'bg-[#EBB9AE]',
    keyClass:
      'bg-[#FFF8F6] border-[#F5CEC5] hover:bg-[#FDE0D9] hover:border-[#E88C7E]',
    keyPawColor: 'text-[#F2C3B8]',
    actionKeyClass: 'bg-[#FDEAE5] border-[#F5CEC5] hover:bg-[#FCDAD1]',
    primaryBtn: 'bg-[#E48071] hover:bg-[#CE6A5B] text-white',
    inputClass: 'bg-[#FFF8F6] border-[#F5CEC5] focus:border-[#E88C7E]',
    dividerClass: 'border-[#F7D9D2]',
    doorFrameStyle: {
      frameBg: '#F6B8AC',
      leafBg: '#FADBD4',
      panelBg: '#FFF7F5',
      panelBorder: '#E79687',
      stepBg: '#EDA396',
      glowColor: '#FCE9E4',
    },
  },

  // 8. แกลเลอรีผลงานและกิจกรรมน้องๆ (Pastel Warm Cream & Honey)
  gallery: {
    name: 'ครีมพาสเทล',
    pageBg: 'bg-[#FFF9F2]',
    cardClass: 'bg-white border-[#EDD8C7]',
    softSurface: 'bg-[#FFF3E8]',
    accentText: 'text-[#D65A69]',
    filledBox: 'bg-[#FCE8EB] border-[#D65A69] text-[#D65A69]',
    emptyBox: 'bg-[#FFF9F2] border-[#E6D0BE] text-[#D6C1AF]',
    emptyDot: 'bg-[#DEC9B8]',
    keyClass:
      'bg-[#FFF9F2] border-[#EAD5C3] hover:bg-[#FFF0E2] hover:border-[#D98A36]',
    keyPawColor: 'text-[#EAD5C3]',
    actionKeyClass: 'bg-[#FFF3E8] border-[#EAD5C3] hover:bg-[#FFE8D6]',
    primaryBtn: 'bg-[#D65A69] hover:bg-[#C24A59] text-white',
    inputClass: 'bg-[#FFF9F2] border-[#E6D0BE] focus:border-[#D65A69]',
    dividerClass: 'border-[#F2E4D8]',
    doorFrameStyle: {
      frameBg: '#F9D8C8',
      leafBg: '#FFE7DC',
      panelBg: '#FFF7F3',
      panelBorder: '#EAB9A5',
      stepBg: '#F2C3AE',
      glowColor: '#FFF3E8',
    },
  },

  // 9. เกมพาสเทลสอยดาวคริสต์มาส BARNHEM
  'star-game': {
    name: 'คริสต์มาสพาสเทล',
    pageBg: 'bg-[#FFF5F2]',
    cardClass: 'bg-white border-[#F2CFD6]',
    softSurface: 'bg-[#FCE8EB]',
    accentText: 'text-[#C84B59]',
    filledBox: 'bg-[#FCE8EB] border-[#D65A69] text-[#C84B59]',
    emptyBox: 'bg-[#FFF9F2] border-[#E6D0BE] text-[#D6C1AF]',
    emptyDot: 'bg-[#DEC9B8]',
    keyClass:
      'bg-[#FFF9F2] border-[#EAD5C3] hover:bg-[#FFF0E2] hover:border-[#D98A36]',
    keyPawColor: 'text-[#EAD5C3]',
    actionKeyClass: 'bg-[#FFF3E8] border-[#EAD5C3] hover:bg-[#FFE8D6]',
    primaryBtn: 'bg-[#D65A69] hover:bg-[#C24A59] text-white',
    inputClass: 'bg-[#FFF9F2] border-[#E6D0BE] focus:border-[#D65A69]',
    dividerClass: 'border-[#F2E4D8]',
    doorFrameStyle: {
      frameBg: '#F7B7C8',
      leafBg: '#FFD9E3',
      panelBg: '#FFF5F8',
      panelBorder: '#E796AC',
      stepBg: '#EEA1B6',
      glowColor: '#FFE6EE',
    },
  },
};
