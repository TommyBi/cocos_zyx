# 心情收纳铺 · 第二轮试听

[离线试听页](listen/index.html) · [配乐串听](music.mp3) · [点击声串听](clicks.mp3) · [首关配音演示](demo.mp4)

本轮以 18:58 的无滴答版本为听感参考。三首新曲均用钢琴和吉他演奏，节奏由低音、短和弦和旋律的错落形成。没有拼接用户录音，没有加入节拍器音轨。本轮仅更新试听材料，客户端未接入任何新音频。

| 编号 | 曲名 | 时长 | 编排 |
| --- | --- | --- | --- |
| M5 | [窗台上的猫](preview/M5.mp3) | 81 秒 | 低音拇指拨弦与明亮钢琴跳音交替，带一点摇摆。 |
| M6 | [一杯半糖](preview/M6.mp3) | 76 秒 | 吉他和弦提前进入，钢琴跟进，节奏最轻快。 |
| M7 | [门前的晚风](preview/M7.mp3) | 75 秒 | 钢琴先唱，尼龙弦接走旋律，在乐句间留出空间。 |

配乐串听在第 0、14、28 秒换曲。点击声按 A、B、C 排列，每组 4 下。

| 点击候选 | 长度 | 声音来源 |
| --- | --- | --- |
| [A 指尖闷弦](preview/P1.wav) | 96 毫秒 | 尼龙弦拨响后立即用手指止音 |
| [B 纸角轻翻](preview/P2.wav) | 83 毫秒 | 低频触碰和一小段纸张纤维摩擦 |
| [C 绒毡琴键](preview/P3.wav) | 121 毫秒 | 带一点指腹触键声的短钢琴音 |

每种点击有三个版本，按主文件、后缀 -2、后缀 -3 轮换。网页上的「色块连点试听」可切换一次播放三下或一次播放一下。首关演示为 M5 和点击 A，其他声音沿用第一轮搭配。尚待用户选择。

## 音源与复验

- 钢琴使用 Alexander Holm 的 [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3)，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。通过 @audio-samples/piano-mp3-velocity4、7、10、13 的 1.0.5 版单音样本做移调、力度分层、声像处理、阻尼和混音。P3 使用同一钢琴音源。保留曲目元数据、试听页署名和本说明。选用相应录音时需在游戏的音乐说明中保留署名与许可信息。
- 尼龙弦使用 Roberto 为 FreePats 录制的 [Spanish Classical Guitar](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html#SpanishClassicalGuitar)，CC0。用同一套单音制作了 P1。[音源原始说明](studio/guitar-source.txt)
- [谱面](studio/tunes.py) · [演奏与混音](studio/duo.py) · [点击声](studio/taps.py) · [采样数、响度和循环接缝](checks/audio.json) · [浏览器回归](checks/player.log)。母带为 studio 目录下的 M5、M6、M7 WAV，44.1 kHz、双声道、24 位。
- 如要重新渲染，在 BANK 环境变量指向的目录放置解压后的 SpanishClassicalGuitar-SFZ+FLAC-20190618 及 grand/v4、v7、v10、v13 下的 package/audio 目录。使用 Python 3、NumPy、SciPy、SoundFile 和 FFmpeg，在 studio 中依次执行 tunes.py、taps.py、verify.py、mix.py 和 build.py。保留 preview 中的上轮动作音效和无声录屏。
