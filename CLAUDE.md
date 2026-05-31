# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Posture Detection v2.0** - A browser-based real-time posture detection system that monitors forward head posture (FHP) using MediaPipe Pose. The system runs entirely client-side with zero server-side processing, ensuring user privacy.

**Key Principle**: Data-driven algorithm design. The v2.0 algorithm was derived from real user data analysis (see DATA-ANALYSIS.md), not assumptions.

**Tech Stack**:
- MediaPipe Pose Landmarker v0.5 (highest accuracy mode, complexity 2)
- Web Audio API (procedural sound synthesis)
- Vanilla JavaScript (zero dependencies)
- HTML5 Canvas for visualization

## Core Detection Algorithm

**Ear-Shoulder Vertical Distance Method** (validated against real user data):

```javascript
// Calculate midpoints
earMidY = (leftEar.y + rightEar.y) / 2
shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2

// Core metric
verticalDistance = shoulderMidY - earMidY

// Classification (empirically derived thresholds)
if (verticalDistance >= 0.35) → Good posture
if (verticalDistance <= 0.32) → Forward lean (trigger warning)
if (0.32 < verticalDistance < 0.35) → Mild forward lean
```

**Why this works**: When head leans forward, vertical distance decreases by ~19.4% (see DATA-ANALYSIS.md for proof). This distinction is sufficient for reliable detection without individual calibration.

**Key landmarks** (MediaPipe indices):
- Nose: 0
- Left/Right Ear: 7, 8
- Left/Right Shoulder: 11, 12
- Left/Right Hip: 23, 24 (visible in full-body view only)

## File Structure & Versions

### Production Versions (use these)

**v2.0 - Data-Driven (PRIMARY)**:
- `index-v2.html` / `index-v2-en.html` - Chinese/English production UI
- `app-v2.js` / `app-v2-en.js` - Core detection logic
- `sounds.js` - 7 alert sounds (Beep, Duck, Sheep, Cat, Dog, Alarm, Ding)
- `styles-v2.css` - v2 specific styles

**v1.0 - Experimental (LEGACY)**:
- `index.html`, `app.js` - Initial hypothesis-based version
- `index-experiment.html`, `app-experiment.js` - Multi-approach comparison

### Documentation (READ THESE FIRST)

Critical reference documents:
- `spec.md` - Original PRD, defines product goals and constraints
- `DATA-ANALYSIS.md` - **Most important**: Real data analysis that proves v2.0 algorithm works
- `EXPERIMENT.md` - Multi-approach experimental design (led to v2.0)
- `DESIGN.md` - v1.0 design rationale
- `TESTING-GUIDE-V2.md` - Systematic testing procedures
- `DIAGNOSIS-GUIDE.md` - How to use debug-landmarks.html

### Debug Tools

- `debug-landmarks.html` - Visualize all 33 MediaPipe landmarks with confidence scores
  - Exports JSON/Markdown reports for analysis
  - Use this to validate algorithm changes before production

## Development Workflow

### Local Development

```bash
# Start local server (required - MediaPipe won't work with file://)
python -m http.server 8000

# Open in browser
open http://localhost:8000/index-v2.html          # Chinese
open http://localhost:8000/index-v2-en.html       # English
open http://localhost:8000/debug-landmarks.html   # Debugging
```

### Testing

**Manual Testing Checklist**:
1. **Baseline**: Sit normally, verify distance ~0.35-0.40
2. **Forward lean**: Lean head forward, verify distance <0.32 and warning triggers after 3s
3. **Sound alerts**: Test all 7 sounds, verify no audio glitches
4. **Calibration**: Test optional calibration feature, verify adjusted thresholds
5. **Edge cases**: Test with hat, headphones, side angle, poor lighting

**Systematic Testing**: Follow `TESTING-GUIDE-V2.md` for complete test matrix.

### Debugging

**To diagnose detection issues**:
1. Open `debug-landmarks.html`
2. Upload test images (correct posture vs forward lean)
3. Check landmark confidence scores (should be >0.99 for ears/shoulders)
4. Export Markdown report to analyze coordinate differences
5. If vertical distance delta <15%, algorithm may need tuning

**Common issues**:
- Ears not detected → User wearing hat/hood → Degrade to nose-based fallback (not implemented yet)
- Shoulders jitter → Increase smoothLandmarks weight in Pose config
- False positives → Threshold too high, lower THRESHOLD_BAD
- False negatives → Threshold too low, raise THRESHOLD_GOOD

## Algorithm Modification Guidelines

**CRITICAL**: Do NOT change thresholds without data justification.

Current thresholds (0.32, 0.35) are empirically derived from real user analysis:
- Correct posture: 0.3701
- Forward lean: 0.2981
- Difference: 19.4%

**If modifying detection logic**:
1. Collect new test data using `debug-landmarks.html`
2. Document findings in DATA-ANALYSIS.md format
3. Update thresholds based on statistical analysis (not guessing)
4. Update TESTING-GUIDE-V2.md with new test cases

**Sound system architecture** (`sounds.js`):
- All sounds procedurally generated (Web Audio API oscillators)
- No external audio files
- `minInterval: 5000ms` prevents alert spam
- Each sound has unique frequency envelope (documented in code comments)

## Deployment

**Platform**: Vercel (automatic deployment)

```bash
# Deploy to production
git add .
git commit -m "feat: description"
git push  # Vercel auto-deploys from main branch

# Manual deploy (if needed)
vercel --prod
```

**Configuration**: `vercel.json`
- Default route: `/` → `index-v2.html` (Chinese version)
- English version: `/index-v2-en.html`
- All HTML/JS/CSS served as static assets
- CORS enabled for MediaPipe CDN resources

**URLs**:
- Production: https://posture-detection-nj2xux7es-ezcat207s-projects.vercel.app
- GitHub: https://github.com/ezcat207/position-detection

## Language Support

**Chinese** (`index-v2.html`, `app-v2.js`):
- Primary version
- All UI text in Chinese
- Language switch button → English

**English** (`index-v2-en.html`, `app-v2-en.js`):
- Full translation
- Separate JS file for translated status messages
- Language switch button → Chinese

**Adding new languages**:
1. Copy `index-v2-en.html` → `index-v2-[lang].html`
2. Copy `app-v2-en.js` → `app-v2-[lang].js`
3. Translate all `updateStatus()` and UI text strings
4. Add language switch button with appropriate flag emoji

## MediaPipe Configuration

Current settings (in `app-v2.js`):

```javascript
pose.setOptions({
    modelComplexity: 2,              // Highest accuracy (DO NOT LOWER)
    smoothLandmarks: true,           // Reduce jitter
    enableSegmentation: false,       // Not needed, saves CPU
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});
```

**Performance**: ~20-30 FPS on modern laptops, ~25-35% CPU usage (single core).

**If performance issues**:
- Lower `modelComplexity` to 1 (acceptable accuracy drop)
- Reduce video resolution (currently 1280x720)
- DO NOT disable `smoothLandmarks` (causes visible jitter)

## Experimental Features (Not in Production)

**Multi-approach comparison** (`index-experiment.html`):
- Runs 4 detection methods simultaneously
- Used during v1.0 → v2.0 algorithm research
- Keep for future algorithm experiments
- Do NOT merge into production (confuses users)

**Approaches tested**:
1. Nose-shoulder X offset → Failed (0.9% difference)
2. Ear-shoulder angle → Moderate (used in v2.0)
3. Nose Y displacement → Requires calibration
4. Nose-ear-shoulder angle → Complex, no benefit over #2

## Privacy & Security

**No data collection**: All processing happens client-side.
- Video never leaves user's browser
- No analytics/tracking beyond Vercel access logs
- No cookies or localStorage (except sound preference)

**Vercel analytics**: Only page views, no user data.

## Known Limitations

1. **Page must stay open**: Browser tab close = detection stops (web app constraint)
2. **Requires visible ears**: Hat/hood wearers may get poor detection (TODO: fallback algorithm)
3. **Lighting sensitive**: Dark room → lower landmark confidence
4. **Single user**: Multi-person scenes confuse MediaPipe (picks first detected person)
5. **Seated posture only**: Standing/walking not supported (per spec.md non-goals)

## Future Work (Tracked in spec.md)

- Slouch detection (hunched back)
- Side tilt detection (head not level)
- Historical data visualization (daily reports)
- Browser extension version (background detection)
- Mobile support (currently desktop-only)

## Git Workflow

**Commit message format**:
```
feat: Add duck quack sound option
fix: Correct threshold for forward lean detection
docs: Update DATA-ANALYSIS.md with new test results
```

**Co-authors** (include in commits):
```
Co-Authored-By: Claude <noreply@anthropic.com>
Co-Authored-By: Happy <yesreply@happy.engineering>
```

**Branching**: Direct commits to `main` (no PR process yet, single contributor).

## Contact & Support

- GitHub Issues: https://github.com/ezcat207/position-detection/issues
- Deployment logs: https://vercel.com/ezcat207s-projects/posture-detection

---

**Last Updated**: 2026-05-31
**Current Version**: v2.0 (Data-Driven Edition)
**Primary Maintainer**: ezcat207
