/**
 * Offline simplified Natural Earth 110m-derived world landmass polygons ([lon, lat] degrees).
 * Bundled directly with zero external map-tile or CDN requests.
 * Public domain geographic outline data.
 */
export interface WorldLandPolygon {
  readonly id: string
  readonly name: string
  readonly ring: readonly (readonly [number, number])[]
}

export const WORLD_LAND_POLYGONS: readonly WorldLandPolygon[] = [
  {
    id: 'north-america',
    name: 'North America',
    ring: [
      [-168, 66], [-162, 70], [-156, 71], [-141, 70], [-130, 70], [-118, 69], [-104, 68],
      [-94, 69], [-83, 66], [-78, 62], [-66, 60], [-56, 53], [-53, 47], [-60, 45],
      [-67, 45], [-70, 42], [-74, 40], [-76, 35], [-81, 31], [-80, 25], [-82, 26],
      [-84, 30], [-90, 29], [-97, 26], [-97, 21], [-91, 18], [-88, 21], [-87, 18],
      [-83, 15], [-83, 10], [-78, 8], [-80, 7], [-84, 9], [-88, 13], [-93, 15],
      [-100, 17], [-105, 20], [-109, 25], [-113, 31], [-110, 24], [-114, 28], [-117, 32],
      [-121, 35], [-124, 40], [-124, 48], [-130, 54], [-138, 59], [-148, 61], [-154, 58],
      [-161, 55], [-166, 60], [-164, 63],
    ],
  },
  {
    id: 'greenland',
    name: 'Greenland',
    ring: [
      [-52, 60], [-43, 60], [-36, 66], [-22, 70], [-18, 77], [-24, 82],
      [-40, 83], [-58, 81], [-70, 77], [-60, 73], [-54, 68],
    ],
  },
  {
    id: 'cuba',
    name: 'Cuba',
    ring: [[-85, 22], [-80, 23], [-74, 20], [-77, 20], [-82, 22]],
  },
  {
    id: 'south-america',
    name: 'South America',
    ring: [
      [-78, 9], [-72, 12], [-62, 10], [-52, 5], [-49, 0], [-41, -3], [-35, -6],
      [-35, -10], [-39, -15], [-41, -22], [-48, -26], [-53, -34], [-58, -38],
      [-65, -43], [-68, -50], [-67, -55], [-73, -54], [-75, -46], [-73, -38],
      [-71, -30], [-70, -18], [-77, -12], [-81, -5], [-79, 2],
    ],
  },
  {
    id: 'eurasia',
    name: 'Eurasia',
    ring: [
      // Western Europe -> Scandinavia -> Arctic Russia -> Chukotka
      [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 57], [5, 60],
      [11, 64], [18, 69], [29, 71], [41, 67], [55, 69], [68, 72], [85, 73], [105, 77],
      [126, 73], [148, 71], [170, 69], [179, 66],
      // Russian Far East -> Korea -> China -> SE Asia -> India -> Arabia -> Med
      [172, 62], [162, 59], [157, 51], [142, 54], [136, 45], [130, 42], [129, 35],
      [126, 37], [124, 40], [120, 39], [122, 37], [120, 34], [122, 31], [120, 26],
      [114, 22], [108, 21], [109, 13], [105, 9], [100, 13], [103, 1], [100, 5],
      [98, 15], [94, 17], [90, 22], [85, 19], [80, 13], [77, 8], [73, 19], [68, 24],
      [62, 25], [56, 26], [51, 29], [48, 30], [56, 22], [53, 16], [44, 13], [39, 21],
      [34, 29], [35, 36], [27, 37], [26, 41], [23, 38], [19, 40], [14, 45], [16, 40],
      [12, 42], [8, 44], [3, 42], [0, 38], [-5, 36],
    ],
  },
  {
    id: 'uk',
    name: 'Great Britain',
    ring: [[-5, 50], [1, 51], [0, 54], [-2, 58], [-5, 58], [-5, 54], [-4, 51]],
  },
  {
    id: 'ireland',
    name: 'Ireland',
    ring: [[-10, 52], [-6, 52], [-6, 55], [-9, 55]],
  },
  {
    id: 'iceland',
    name: 'Iceland',
    ring: [[-24, 64], [-14, 64], [-14, 66], [-23, 66]],
  },
  {
    id: 'africa',
    name: 'Africa',
    ring: [
      [-6, 36], [10, 37], [11, 33], [20, 32], [32, 31], [35, 25], [43, 12],
      [51, 11], [45, 2], [40, -5], [40, -15], [35, -24], [28, -33], [18, -34],
      [14, -22], [12, -12], [9, -2], [9, 4], [2, 6], [-8, 5], [-16, 12],
      [-17, 15], [-15, 24], [-10, 30],
    ],
  },
  {
    id: 'madagascar',
    name: 'Madagascar',
    ring: [[44, -25], [47, -25], [50, -15], [49, -12], [45, -17]],
  },
  {
    id: 'sri-lanka',
    name: 'Sri Lanka',
    ring: [[80, 6], [82, 7], [81, 10], [80, 9]],
  },
  {
    id: 'japan-honshu',
    name: 'Japan',
    ring: [
      [130, 31], [132, 33], [136, 34], [140, 35], [141, 38], [141, 41],
      [145, 44], [142, 45], [140, 42], [139, 38], [136, 36], [131, 34], [129, 32],
    ],
  },
  {
    id: 'taiwan',
    name: 'Taiwan',
    ring: [[120.2, 22], [121.6, 22.8], [122, 25.1], [121, 25.2], [120.1, 23.5]],
  },
  {
    id: 'philippines',
    name: 'Philippines',
    ring: [[120, 14], [122, 18], [126, 8], [123, 7], [121, 11]],
  },
  {
    id: 'sumatra',
    name: 'Sumatra',
    ring: [[95, 5], [99, 3], [105, -5], [104, -6], [98, 0]],
  },
  {
    id: 'java',
    name: 'Java',
    ring: [[105, -6], [114, -7], [114, -8.5], [106, -7.2]],
  },
  {
    id: 'borneo',
    name: 'Borneo',
    ring: [[109, 1], [114, 4], [118, 6], [119, 1], [116, -4], [110, -3]],
  },
  {
    id: 'new-guinea',
    name: 'New Guinea',
    ring: [[131, -2], [141, -3], [150, -10], [145, -8], [136, -5]],
  },
  {
    id: 'australia',
    name: 'Australia',
    ring: [
      [114, -22], [122, -18], [131, -12], [136, -12], [142, -11], [146, -18],
      [153, -27], [150, -37], [141, -38], [136, -35], [129, -32], [115, -34], [113, -26],
    ],
  },
  {
    id: 'tasmania',
    name: 'Tasmania',
    ring: [[145, -41], [148, -41], [147, -43.5], [145, -43]],
  },
  {
    id: 'new-zealand',
    name: 'New Zealand',
    ring: [[167, -46], [171, -44], [174, -41], [178, -37], [174, -35], [173, -39], [169, -43]],
  },
]

export interface GeoCityPreset {
  readonly id: string
  readonly label: string
  readonly labelZh: string
  readonly countryCode: string
  readonly lat: number
  readonly lon: number
}

export const COMMON_GEO_CITIES: readonly GeoCityPreset[] = [
  { id: 'beijing', label: 'Beijing, CN', labelZh: '北京 (CN)', countryCode: 'CN', lat: 39.9, lon: 116.4 },
  { id: 'shanghai', label: 'Shanghai, CN', labelZh: '上海 (CN)', countryCode: 'CN', lat: 31.23, lon: 121.47 },
  { id: 'shenzhen', label: 'Shenzhen, CN', labelZh: '深圳 (CN)', countryCode: 'CN', lat: 22.54, lon: 114.06 },
  { id: 'hong-kong', label: 'Hong Kong, HK', labelZh: '香港 (HK)', countryCode: 'HK', lat: 22.32, lon: 114.17 },
  { id: 'taipei', label: 'Taipei, TW', labelZh: '台北 (TW)', countryCode: 'TW', lat: 25.03, lon: 121.57 },
  { id: 'tokyo', label: 'Tokyo, JP', labelZh: '东京 (JP)', countryCode: 'JP', lat: 35.68, lon: 139.69 },
  { id: 'singapore', label: 'Singapore, SG', labelZh: '新加坡 (SG)', countryCode: 'SG', lat: 1.35, lon: 103.82 },
  { id: 'los-angeles', label: 'Los Angeles, US', labelZh: '洛杉矶 (US)', countryCode: 'US', lat: 34.05, lon: -118.24 },
  { id: 'san-jose', label: 'San Jose, US', labelZh: '圣何塞 (US)', countryCode: 'US', lat: 37.34, lon: -121.89 },
  { id: 'new-york', label: 'New York, US', labelZh: '纽约 (US)', countryCode: 'US', lat: 40.71, lon: -74.01 },
  { id: 'london', label: 'London, GB', labelZh: '伦敦 (GB)', countryCode: 'GB', lat: 51.51, lon: -0.13 },
  { id: 'frankfurt', label: 'Frankfurt, DE', labelZh: '法兰克福 (DE)', countryCode: 'DE', lat: 50.11, lon: 8.68 },
  { id: 'sydney', label: 'Sydney, AU', labelZh: '悉尼 (AU)', countryCode: 'AU', lat: -33.87, lon: 151.21 },
]
