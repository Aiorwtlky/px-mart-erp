// Only match the original ERP sample records. The operational database stays unchanged.
export const pxCatalog = [
  {
    id: "PROD-WS-001",
    original: "We Sweet 鮮奶捲",
    barcode: "4710018123456",
    name: "WE SWEET 生乳捲",
    image: "/images/pxbox/roll.png",
    url: "https://www.pxmart.com.tw/exclusive/WE%20SWEET",
    sample: ["盒裝", "盒", "CHILLED", 9, 4, 65, 3],
  },
  {
    id: "PROD-MK-002",
    original: "光泉全脂鮮乳 936ml",
    barcode: "4710105012345",
    name: "丹醇研選 丹醇小農牛乳 930ml",
    image: "/images/pxbox/milk.jpg",
    photoSource: "https://down-tw.img.susercontent.com/file/tw-11134207-7r992-ln6ofq3bjdsp7b",
    url: "https://pxbox.es.pxmart.com.tw/product/687618",
    sample: ["930ml", "瓶", "CHILLED", 58, 39, 62, 7],
  },
  {
    id: "PROD-VG-003",
    original: "產銷履歷有機高麗菜",
    barcode: "4719888000112",
    name: "盛花園蔬果 台中梨山高麗菜",
    image: "/images/pxbox/cabbage.jpg",
    photoSource: "https://image.pxgo.com.tw/pic/2026/1/22/ff8942a0c3dc4ba3b86c37f51b9abf65.jpg",
    url: "https://pxbox.es.pxmart.com.tw/product/315703",
    sample: ["1.2–1.5kg／顆", "顆", "CHILLED", 18, 12, 48, 5],
  },
  {
    id: "PROD-BK-004",
    original: "全聯阪急麵包 奶酥菠蘿",
    barcode: "4710099556677",
    name: "全聯阪急麵包 淺草大菠蘿",
    image: "/images/pxbox/bun.jpg",
    url: "https://www.pxmart.com.tw/exclusive/全聯阪急麵包",
    sample: ["單個", "個", "AMBIENT", 12, 6, 20, 2],
  },
  {
    id: "PROD-FZ-005",
    original: "灣仔碼頭高麗菜豬肉水餃",
    barcode: "4710222334455",
    name: "如意生技 純素高麗菜植物肉水餃 400g",
    image: "/images/pxbox/656150.jpg",
    url: "https://pxbox.es.pxmart.com.tw/product/656150",
    sample: ["約 18 粒／包", "包", "FROZEN", 24, 16, 110, 65],
  },
] as const;
export function pxProduct(id: string, name: string) {
  return pxCatalog.find((item) => item.id === id && item.name === name);
}
