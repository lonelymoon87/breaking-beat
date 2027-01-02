# How a song becomes a round · 曲谱说明

[Track catalog](../src/tracks.json) → [Beat grid](../charts/beats.json) → [Choreography](../scripts/choreo.mjs) → [Game clock](../src/engine.js)

Each track has a permanent numeric ID for saves and a slot for choreography. Two recordings share each slot. A slot combines one of four focus areas with one of three tempos. Keep IDs stable when editing titles.

Each phrase in the choreography script lists movement codes in order. A number sets the duration in beats. A trailing `!` separates a phrase for the preview. Sustained poses of two beats or more end precisely on the next boundary. Resets, breathing cues and individual pulses use short blocks. When another note begins on the release beat, lift and press on that beat. For example, `tilt_L6! center2` holds a left tilt for six beats and returns to center for two. Edit the script and rebuild to regenerate [the blueprint](choreo-blueprint.json).

The audio clock starts a four-beat count-in at the measured phase. Both modes use the same movement times. Rhythm adds key assignments and release notes. Two beats follow the last move.

---

每首歌用固定编号关联存档，用槽位选择编舞。四个部位各有三档节奏，每档的两首歌共用一套动作。改曲名时请保留编号。

编舞脚本按乐句排列动作，数字表示持续拍数，末尾的 `!` 用来分隔预告乐句。持续两拍及以上的发力和伸展画长条，回位、呼吸提示与单次脉冲画短块。尾标与下一块同拍时，松开再按。例如 `tilt_L6! center2` 表示头向左倾六拍，再用两拍回正。修改脚本后重新构建，即可生成新的动作表。

两种模式都以音频时间为准。从实测起拍点开始倒数四拍，最后一个动作结束后留两拍收尾。音游模式在同一套动作上增加按键和松手判定。
