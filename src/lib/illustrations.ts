import { articleById } from './book';
import { genreOf } from './presentation';

// The home selection and the opening page use the same plate. Excerpt offsets
// are paragraph indexes in the original text, never a second copy of the work.
interface Plate {
  id: string;
  alt: string;
  start?: number;
  lines?: number;
  readerOnly?: boolean;
}

const plates: Plate[] = [
  { id: 'tianhuaban', alt: '陈简望向窗外的高架煤车，烟痕在低垂的云层里勾出一架白色客机' },
  { id: 'x_gangchengdong', alt: '咖啡杯中的深色液面延伸成海，海堤上有人迎风骑行', start: 1 },
  { id: 'a10', alt: '江畔白衣吹笛，群鸟掠过水面，渐渐融入波光', start: 1, lines: 3 },
  { id: 'a30', alt: '从雨伞间仰望巨大的橙色飞艇掠过天空', start: 1 },
  { id: 'x_wanfangjie', alt: '街道向不同方向散开，风扬起一条橙色围巾', lines: 4 },
  { id: 'a24', alt: '翻卷的床单化作深蓝色巨浪，帆船驶进梦里', lines: 2 },
  { id: 'a28', alt: '访客推开一道橙色门缝，长长的影子重叠成一排侧脸', lines: 3 },
  { id: 'x_gouyade', alt: '便利店的橙色灯光里，两道走远的影子重新交叠', lines: 2 },
  { id: 'a35', alt: '一串玻璃汽水瓶被提起，浮冰之间映出破碎的倒影', start: 2 },
  { id: 'x_pusa', alt: '两块石头旁升起一缕青烟，勾出低垂的眼睑' },
  { id: 'a11', alt: '桥上两人背向而行，水中倒影却依然相望', start: 2, lines: 2 },
  { id: 'x_jia', alt: '海面上亮着一扇橙色的门，船下游过一头巨大的海豚', start: 1 },
  { id: 'a25', alt: '长安旧署，木柜中的竹签飘向残破的城郭', start: 1 },
  { id: 'a26', alt: '少年对着电脑，屏幕亮光里，空课桌在灰雪中延伸', start: 3 },
  { id: 'a31', alt: '泰晤士河暮色里，一面巨大的钟盘正在碎裂', start: 1 },
  { id: 'a33', alt: '宇航员漂浮在日食的光弧旁，身后拖着细长的系绳' },
  { id: 'a12', alt: '蝉翼的脉络化作河流，竹筏在风里漂行', lines: 3 },
  { id: 'a03', alt: '雨后校门映入水面，红鲤穿过倒影' },
  { id: 'postscript', alt: '窗上的壁虎望向空教室，纸飞机从练习本上飞起' },
  { id: 'a09', alt: '雪夜里，两串脚印从树下通往远处奔跑的身影', readerOnly: true },
  { id: 'a13', alt: '橙红落叶卷起，枯叶的轮廓与远处的旷野相接', readerOnly: true },
  { id: 'a34', alt: '橘红沙海之中，一辆孤车驶向倾斜的输电塔', readerOnly: true },
];

export const illustrations = new Map(
  plates.map(({ id, alt }) => [id, { src: '/covers/' + id + '.webp', alt }]),
);
export function selectedWorks() {
  return plates
    .filter((p) => !p.readerOnly)
    .map(({ id, start = 0, lines = 1 }) => {
      const article = articleById.get(id)!;
      const opening = article.chapters?.[0];
      const body = opening?.body ?? article.body;
      const text = body.slice(start, start + lines).join(article.kind === 'verse' ? '\n' : '');
      const excerpt =
        text.length > 76
          ? text.slice(0, 76).replace(/[，。；、：]?[^，。；、：]*$/, '') + '…'
          : text;
      return { article, opening, excerpt, genre: genreOf(article), art: illustrations.get(id)! };
    });
}
