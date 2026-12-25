# AGENTS.md (OpenCode / Codex / Universal AI Agents)

Follow the **5 Mandatory Working Rules** in `skills/ai-director/SKILL.md` and the full kit playbook in [CLAUDE.md](CLAUDE.md):

1. **Build & verify 1 beat (5–8 s) at a time** — never write a full 100 s video blindly.
2. **Enforce the 3-Gate Pipeline**:
   - Gate 1: `.github/workflows/preview-stills.yml` (`preview_sheet.jpg` + `selfcheck.txt`)
   - Gate 2: `.github/workflows/render-bundle.yml` with `width=360` (fast moving draft + `qa_audit.py` `motion_strip.png`)
   - Gate 3: `.github/workflows/render-bundle.yml` with `width=1080` (20 workers) ONLY after Gates 1 & 2 pass.
3. **Compare `REF | REMAKE` frames side-by-side** against reference frames from `refs-v1` before advancing.
4. **Split `.glb` CC0 + Code Mechanisms**: use `.glb` models for complex animals/vehicles/props and Three.js code for moving joints, hinges, X-rays, and `ExtrudeGeometry` shells.
5. **Follow Trigger & Timing Law** (`STYLE.md`, `MOTION.md`, `CRAFT.md`): `0.0–1.5 s` immediate kinetic hook, close-up priority (`~88%`), `0.25 s` burst + `0.60 s` hold, `-100 ms` visual lead, and `impactShake()` + `impactBurst` + shock expressions on consequences.
6. **Every Visual Change MUST Have a Visible Trigger ("No Magic Snaps")**: Never snap colors, split objects, or pop parts out of nowhere — always animate the physical tool + action first (spray can + mist sweep while painting; grinder + glowing cut line + spark shower before lid opens; welding torch + flying sparks on every joint).
