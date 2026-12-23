# 心情收纳铺 · 声音试听

[打开离线试听页](listen/v1.html) · [首关配音演示](demo.mp4) · [四首音乐串听](music.mp3) · [五种动作逐行串听](effects.mp3)

试听页可直接用浏览器打开。点击曲名循环播放，拖动波形跳转。每行动作选一个声音，可在音乐播放时反复试听。「配画面试听」把当前选择配到一段 11.83 秒的首关录屏上，可以关闭配乐。「复制选择」会得到一份可发回聊天的清单。试听选择只保存在当前浏览器。

游戏代码仅调整震动。四首曲子、动作音效和两个结算原声等选定后再接入活动。

## 四首循环曲

| 编号 | 曲名 | 速度与节拍 | 听感 |
| --- | --- | --- | --- |
| M1 | [窗边的晴天](preview/M1.mp3) | 74 BPM，4/4，1 分 18 秒 | 吉他弹分解和弦，钢琴唱主旋律，后段换吉他接一句。 |
| M2 | [藤篮小圆舞](preview/M2.mp3) | 84 BPM，3/4，1 分 09 秒 | 吉他领奏，钢琴轻托第二、三拍，像小步摇摆。 |
| M3 | [雨后的信](preview/M3.mp3) | 62 BPM，4/4，1 分 17 秒 | 钢琴长音与吉他短句轮流出现，四首里留白最多。 |
| M4 | [柚子苏打](preview/M4.mp3) | 86 BPM，4/4，1 分 07 秒 | 木吉他轻轻切分，钢琴短句更活泼。 |

音乐串听每 14 秒换一首，顺序为 M1、M2、M3、M4。母带为 44.1 kHz 双声道 24 位 WAV，试听为 192 kbps MP3。按整段小节循环，尾音混入开头。四条解码长度与对应母带逐一相同，响度为 −20.3 至 −20.2 LUFS。见[实测数据](checks/audio.json)。

## 动作音效

| 动作 | A 自然 | B 轻亮 | C 俏皮 | 常速时点 |
| --- | --- | --- | --- | --- |
| 点击色块 | [木扣轻点](preview/P1.wav) | [水珠叮咚](preview/P2.wav) | [软塞啵啵](preview/P3.wav) | 115 至 150 毫秒，贴合蓄力起跳。 |
| 收进篮子 | [藤篮轻落](preview/B1.wav) | [三颗风铃](preview/B2.wav) | [弹跳水珠](preview/B3.wav) | 满盒后间隔 70 毫秒，单粒尾音 260 毫秒。 |
| 加一格 | [木块叠放](preview/H1.wav) | [星光木琴](preview/H2.wav) | [滑轨卡扣](preview/H3.wav) | 总长 680 毫秒，第 381 毫秒卡住。 |
| 扫帚清空 | [软毛轻扫](preview/S1-6.wav) | [扫起气泡](preview/S2-6.wav) | [木格回弹](preview/S3-6.wav) | 130 毫秒接触第一格，每隔 87 毫秒扫下一格。 |
| 融化试剂 | [水滴化开](preview/D1.wav) | [细泡闪烁](preview/D2.wav) | [咕嘟浓泡](preview/D3.wav) | 总长 890 毫秒。116 毫秒触纸，712 毫秒液面退到底。 |

[音效串听](effects.mp3)从上往下，每行动作依次播放 A、B、C。第一行每种轻点连响三次。默认演示采用 M1、点击 A、入篮 B、加格 A、扫帚 A、试剂 C。

[胜利候选](preview/win.mp3)取自排排消的超越欢呼，当前主玩法没有独立的胜利音轨。[失败](preview/loss.mp3)取自游戏结束声。两个文件与 effects 分包中的原件逐字节相同。

## 交接与复验

- 正式接入时，B1、B2、B3 是三连试听文件。实际应按每颗进篮的画面依次触发对应的单粒文件（如 B2-1、B2-2、B2-3）。清空、融化或复活可直接入篮。扫帚按暂存格总数挑选后缀 -5、-6、-7，分别为 805、892、979 毫秒。加格在格子弹入时开始，扫帚在清扫启动时开始，试剂在选中纸片开始滴落时播放。
- [画面时点](studio/cues.json)由 Cocos Web 首关常速录制，共 355 帧，30 fps，剪去模拟视频与等待。录屏中的六格清扫与入口单独试听的格数选择独立。录屏和混音只用于试听。
- [触摸回归](checks/haptics.log)使用 390×844、320×568 的本地 Web Debug 与模拟微信短震接口。入口、横幅、三个道具和有效取块各一次，满盒三颗依次入篮各一次。取消触摸、加至七格后禁用、关闭震动均无反馈。微信真机触感待验。
- [试听页回归](checks/page.log)覆盖循环跨界、逐一切换、关闭音乐听动作、重播、复制和刷新保留选择。使用桌面及手机布局，未做微信真机音频解码测试。
- [编曲脚本](studio/score.py)与四份 M*-notes.json 记录乐器、音高、时值和力度。使用 FreePats [Upright Piano KW](https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html#UprightKW) 与 [Spanish Classical Guitar](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html#SpanishClassicalGuitar) 的 CC0 单音采样。原始说明见[钢琴](studio/piano-source.txt)、[吉他](studio/guitar-source.txt)和[CC0](studio/cc0.txt)。[音效脚本](studio/effects.py)以噪声滤波、木块共振和变频气泡合成动作音效。
- 如需重新渲染，将上述两个音源的 SFZ+FLAC 版本（20220221 和 20190618）解压到 studio。使用 Python 3、NumPy、SciPy、SoundFile 与 FFmpeg，依次在 studio 运行 score.py、effects.py、verify.py、mix.py、build.py。只重建试听页时可直接运行 build.py。
