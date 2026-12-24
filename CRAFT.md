# CRAFT.md — Audio, Pacing, Acting, Typography, Composition & VFX in Numbers

> **Measured across all 15 reference Shorts** (intentionally excludes #2 script/storytelling).

## At a Glance

| Layer | Key Metric | Measured Value |
| :--- | :--- | ---: |
| **#1 Audio / SFX** | Speech / Floor / Peak | **`-18.3` / `-42.3` / `-15.5 dB`** (`DR 25.1 dB`) |
| **#1 Audio / SFX** | SFX spikes / Pauses / Est. WPM | **`77.1/min`** · **`14.6/min`** (`0.25 s`) · **`178.6 WPM`** |
| **#3 Pattern Interrupts** | Visual reset cadence | **`19.3/min`** · gap **`2.38 s`** (IQR `1.5–4.0 s`) |
| **#4 Facial Acting** | Blink vs Head-turn duration | Blink **`6.0 f`** (`100.0 ms`) · Turn **`8.0 f`** (`133.3 ms`) |
| **#5 Typography** | White caption Y / H / Stroke | **`Y=68.7%`** · **`H=4.46%`** · **`1.9 px`** @ 1080w |
| **#5 Typography** | Yellow callout Y / H / W | **`Y=42.9%`** · **`H=14.88%`** · **`W=33.9%`** |
| **#6 Composition** | Hero height / area / Y-center | **`H=62.2%`** · **`A=37.5%`** · **`Y=34.8%`** |
| **#6 Composition** | Shot scale split | Close-up **`88.7%`** · Med **`11.3%`** · Wide **`1.2%`** |
| **#7 VFX / Particles** | Fire / Smoke / X-Ray / Sparks | Fire `75.4%` · Smoke `0.9%` · X-Ray `59.4%` · Sparks `0.0/min` |

---

## #1 Audio & Sound Design
- **Music bed detected (`floor > -48 dB`)**: **`100.0%`** of Shorts
- **Spectral centroid**: **`1131.0 Hz`**
- **Frequency balance (Low / Mid / High)**: **`33.4%`** / **`42.4%`** / **`23.5%`**
- **SFX transient density**: **`77.1 events/min`**
- **Voice pause rhythm**: **`14.6 pauses/min`** (median `0.25 s`)
- **Estimated speech tempo**: **`178.6 WPM`** (RMS syllable-peak proxy)

## #3 Pattern Interrupts (Retention Pacing)
- **Total interrupt cadence** (cuts + zoom-punches + yellow callout entries): **`19.3/min`**
- **Inter-interrupt gap**: median **`2.38 s`** (IQR `1.5–4.0 s`)

## #4 Facial Micro-Acting (Native 60fps)
- **Localized blink pulse (`<4.5%` ROI)**: **`6.0 frames`** (`100.0 ms`)
- **Head-turn / expression shift (`4.5–22%` ROI)**: **`8.0 frames`** (`133.3 ms`)

## #5 Typography & Accent Color Shares
- **White caption**: center `Y=68.7%`, height `4.46%`, ink stroke **`1.9 px`** (1080w)
- **Yellow callout**: center `Y=42.9%`, height `14.88%`, width `33.9%`
- **Accent pixel share (avg)**: yellow `1.47%` · red `0.92%` · cyan `1.8%` · green `1.26%`

## #6 Composition & 9:16 Subject Scale
- **Top sky/open background**: median **`1.2%`** of frame height
- **Hero subject bounding height**: median **`62.2%`** (area `37.5%`, vertical center `Y=34.8%`)
- **Shot scale mix**: close-up **`88.7%`** · medium **`11.3%`** · wide **`1.2%`**

## #7 VFX & Particle Signature
- **Fire/ember frames**: present in **`75.4%`** of footage (p90 area `6.57%`)
- **Soft smoke / mist puffs**: median area **`0.9%`** of upper frame
- **X-Ray / cyan cutaway overlays**: present in **`59.4%`** of footage
- **Bright spark flashes**: **`0.0/min`**

## Per-Video Breakdown

| Video | WPM | SFX/m | Int Gap | Blink | Cap Y | Hero H% | Scale (C/M/W) |
| :--- | ---: | ---: | ---: | :---: | ---: | ---: | :---: |
| `codebruh_-_Don_t_give_your_Alien_C` | 176.2 | 82.2 | 2.5s | - | 68.6% | 62.2% | 90.2/8.5/1.2% |
| `codebruh_-_Drone_propellers_do_NOT` | 166.7 | 85.5 | 2.75s | - | 68.7% | 62.2% | 81.8/15.6/2.6% |
| `codebruh_-_How_to_Escape_from_the_` | 178.1 | 71.6 | 2.38s | - | 68.7% | 62.2% | 91.2/8.8/0.0% |
| `codebruh_-_How_to_live_in_a_Shippi` | 160.3 | 64.4 | 1.75s | - | 68.7% | 62.2% | 88.7/11.3/0.0% |
| `codebruh_-_How_to_walk_your_human_` | 178.6 | 81.7 | 2.38s | - | 68.7% | 62.2% | 100.0/0.0/0.0% |
| `codebruh_-_If_you_build_a_Storm_Ch` | 183.1 | 60.8 | 2.0s | - | 68.7% | 59.4% | 76.1/19.7/4.2% |
| `codebruh_-_If_you_put_a_thief_insi` | 200.4 | 77.1 | 2.25s | - | 68.7% | 62.2% | 97.5/2.5/0.0% |
| `codebruh_-_If_your_Platypus_close_` | 179.4 | 78.7 | 2.75s | - | 68.7% | 62.2% | 66.7/30.2/3.1% |
| `codebruh_-_If_your_human_pet_has_a` | 174.4 | 80.9 | 2.5s | 6.0f | 68.7% | 62.2% | 73.4/19.0/7.6% |
| `codebruh_-_Never_give_pizza_to_you` | 178.3 | 63.2 | 2.75s | - | 68.7% | 62.2% | 74.7/18.4/6.9% |
| `codebruh_-_This_Is_NOT_Called_a_Bu` | 186.0 | 89.6 | 3.38s | - | 70.2% | 40.3% | 33.3/40.6/26.1% |
| `codebruh_-_What_if_you_find_lonely` | 195.9 | 68.4 | 2.38s | - | 68.7% | 62.2% | 79.5/12.8/7.7% |
| `codebruh_-_Why_your_ATM_PIN_only_h` | 178.6 | 74.1 | 2.12s | - | 68.7% | 62.2% | 100.0/0.0/0.0% |
| `codebruh_-_Your_Tiger_secretly_LOV` | 193.7 | 80.2 | 2.38s | - | 70.2% | 62.2% | 91.4/7.5/1.1% |
| `codebruh_-_Your_grill_needs_these_` | 189.8 | 68.3 | 3.0s | - | 68.7% | 62.2% | 97.6/2.4/0.0% |
