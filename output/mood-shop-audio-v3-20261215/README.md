# 心情收纳铺 · 第三轮试听

[离线试听页](listen/index.html) · [三首主句串听](music.mp3) · [点击连听](clicks.wav) · [首关合听](demo.mp4)

三首都由尼龙弦吉他唱主旋律。开头两小节先问后答，第三小节原样重复第一句。第 9 小节换一段旋律，第 17 小节回到开头。曲名按钮播放整首，默认循环。「单听主旋律」只放开头四小节的吉他声部，约 10 秒。串听按下表顺序，在约 10.8 秒、20.8 秒切换。无滴答版参考录音仅用于对照，试听文件未使用原曲音频。

| 完整循环 | 单听主旋律 | 速度 | 时长 | 编排 |
| --- | --- | --- | --- | --- |
| [M8 摇椅上的午后](preview/M8.mp3) | [吉他](preview/soloM8.mp3) | 92 BPM | 62.61 秒 | 咪、嗦、啦、嗦，再接咪、来、哆。贝斯和底鼓一起摇摆，低声钢琴只铺和弦。 |
| [M9 树荫下的冰茶](preview/M9.mp3) | [吉他](preview/soloM9.mp3) | 99 BPM | 58.18 秒 | 两个同音短句起头，吉他切分和手鼓交错。电钢琴轻轻托底。 |
| [M10 风吹白窗帘](preview/M10.mp3) | [吉他](preview/soloM10.mp3) | 84 BPM | 68.57 秒 | 长音起头，向低处落。分解和弦、贝斯和鼓刷伴奏，无琴键声部。 |

## 动作

| 操作 | 本轮试听 | 常速画面 |
| --- | --- | --- |
| 取块 | [低音轻嘟](preview/P.wav) | 91 毫秒，主峰约 211 Hz，峰值 −16.9 dBFS。单点与连点用同一份声音，音高和音量固定。 |
| 入篮 | [C 弹跳水珠](preview/B3.wav) | 单独试听间隔 70 毫秒。画面按三颗落篮各自的帧触发 B3-1、B3-2 和 B3-3。 |
| 加一格 | [C 滑轨卡扣](preview/H3.wav) | 680 毫秒，第 381 毫秒卡住。 |
| 扫帚 | [A 软毛轻扫](preview/S1-6.wav) | [5 格](preview/S1-5.wav)、6 格、[7 格](preview/S1-7.wav) 分别为 805、892、979 毫秒。首关演示为 6 格。 |
| 试剂 | [C 咕嘟浓泡](preview/D3.wav) | 890 毫秒，第 116 毫秒接触，第 712 毫秒液面退到底。 |

以上四项暂选和第二轮文件逐字节相同。排排消没有独立的胜利音轨，[胜利](preview/win.mp3)暂用超越欢呼，[失败](preview/loss.mp3)沿用游戏结束声。两段都直接取自项目。选曲与试听仅在本地进行，未接入游戏。

[首关合听](demo.mp4)为 M8 与上述音效。网页可更换曲目或关掉音乐，画面长 355 帧、每秒 30 帧，动作跟随[录屏时点](studio/cues.json)。改变扫帚格数仅影响单独试听。

## 音源和复验

- 吉他使用 Roberto 为 FreePats 录制的 [Spanish Classical Guitar](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html#SpanishClassicalGuitar)，[CC0](https://creativecommons.org/publicdomain/zero/1.0/)。[原始说明](studio/guitar-source.txt)
- M8 伴奏钢琴使用 Alexander Holm 的 [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3)，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。对 velocity4 单音进行移调、均衡、包络和混音处理。选用 M8 时保留署名、出处、修改说明和许可链接。[样本说明](studio/piano-source.md)
- [编曲](studio/band.py) · [乐器与混音](studio/instruments.py) · [点击声](studio/tap.py) · [音频检查](checks/audio.json) · [网页检查](checks/http-player.log) · [离线检查](checks/player.log)
- 44.1 kHz 双声道 24 位 WAV 母带在 studio 目录。试听为 224 kbps MP3，解码帧数与母带一致，三首均约 −20 LUFS。游戏内实际音量、循环和真机震感需在设备上复核。
- 重新渲染需要 Python 3、NumPy、SciPy、SoundFile 和 FFmpeg。BANK 目录放置解压后的 SpanishClassicalGuitar-SFZ+FLAC-20190618 及 grand/v4/package/audio 目录。保留 preview 中选定的动作声、结算和无声录屏，在 studio 依次运行 band.py、tap.py、verify.py、mix.py 和 build.py。test.cjs 使用 Playwright 和本机 Chrome。
