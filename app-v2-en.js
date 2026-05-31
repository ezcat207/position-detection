// Posture Detection v2.0 - English Version
// Algorithm: Ear-Shoulder Vertical Distance Method
// Data Source: Correct vs Lean Forward Analysis

class PostureDetectionV2 {
    constructor() {
        // DOM Elements
        this.videoElement = document.getElementById('videoElement');
        this.canvasElement = document.getElementById('canvasElement');
        this.canvasCtx = this.canvasElement.getContext('2d');

        this.statusDot = document.getElementById('statusDot');
        this.statusText = document.getElementById('statusText');
        this.distanceDisplay = document.getElementById('distanceValue');
        this.thresholdDisplay = document.getElementById('thresholdValue');
        this.durationDisplay = document.getElementById('duration');
        this.warningOverlay = document.getElementById('warningOverlay');

        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.calibrateBtn = document.getElementById('calibrateBtn');

        // State
        this.isRunning = false;
        this.pose = null;
        this.camera = null;

        // Thresholds (based on real data analysis)
        this.THRESHOLD_GOOD = 0.35;      // >= 0.35 is good posture
        this.THRESHOLD_BAD = 0.32;       // <= 0.32 is forward lean
        this.WARNING_DURATION = 3000;    // Warning trigger time (ms)

        // Current detection data
        this.currentDistance = 0;
        this.currentStatus = 'unknown';
        this.badPostureStartTime = null;
        this.badPostureDuration = 0;

        // Calibration data (optional)
        this.baseline = null;
        this.calibrationSamples = [];
        this.isCalibrating = false;

        // Sound alerts (using sound effects library)
        this.soundEffects = new SoundEffects();

        // Bind events
        this.startBtn.addEventListener('click', () => this.start());
        this.stopBtn.addEventListener('click', () => this.stop());
        this.calibrateBtn.addEventListener('click', () => this.calibrate());

        // Sound toggle
        const soundToggle = document.getElementById('soundToggle');
        if (soundToggle) {
            soundToggle.addEventListener('change', (e) => {
                this.soundEffects.setEnabled(e.target.checked);
            });
        }

        // Sound type selection
        const soundType = document.getElementById('soundType');
        if (soundType) {
            soundType.addEventListener('change', (e) => {
                this.soundEffects.setSoundType(e.target.value);
            });
        }

        // Test sound button
        const testSoundBtn = document.getElementById('testSoundBtn');
        if (testSoundBtn) {
            testSoundBtn.addEventListener('click', () => {
                this.soundEffects.test();
            });
        }
    }

    // Play alert sound (using sound effects library)
    playBeep() {
        this.soundEffects.play();
    }

    async start() {
        try {
            this.updateStatus('Initializing camera...', 'loading');

            // Initialize MediaPipe Pose
            this.pose = new Pose({
                locateFile: (file) => {
                    return `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`;
                }
            });

            this.pose.setOptions({
                modelComplexity: 2,  // Highest accuracy (consistent with data analysis)
                smoothLandmarks: true,
                enableSegmentation: false,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });

            this.pose.onResults((results) => this.onPoseResults(results));

            // Start camera
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: 1280,
                    height: 720,
                    facingMode: 'user'
                }
            });

            this.videoElement.srcObject = stream;
            await this.videoElement.play();

            // Set canvas size
            this.canvasElement.width = this.videoElement.videoWidth;
            this.canvasElement.height = this.videoElement.videoHeight;

            // Start detection
            this.camera = new Camera(this.videoElement, {
                onFrame: async () => {
                    await this.pose.send({ image: this.videoElement });
                },
                width: 1280,
                height: 720
            });

            await this.camera.start();

            this.isRunning = true;
            this.startBtn.disabled = true;
            this.stopBtn.disabled = false;
            this.calibrateBtn.disabled = false;
            this.updateStatus('Detecting...', 'active');

        } catch (error) {
            console.error('Start failed:', error);
            this.updateStatus('Start failed: ' + error.message, 'error');
            alert('Unable to start camera, please check permission settings');
        }
    }

    stop() {
        if (this.camera) {
            this.camera.stop();
        }

        if (this.videoElement.srcObject) {
            this.videoElement.srcObject.getTracks().forEach(track => track.stop());
        }

        this.isRunning = false;
        this.startBtn.disabled = false;
        this.stopBtn.disabled = true;
        this.calibrateBtn.disabled = true;
        this.updateStatus('Stopped', 'idle');
        this.warningOverlay.classList.remove('show');
    }

    calibrate() {
        if (!this.isRunning) return;

        if (this.currentDistance === 0) {
            alert('Please wait for posture detection before calibrating');
            return;
        }

        // Start 5-second calibration sampling
        this.isCalibrating = true;
        this.calibrationSamples = [];
        this.updateStatus('Calibrating... Maintain good posture for 5 seconds', 'calibrating');

        setTimeout(() => {
            this.isCalibrating = false;

            if (this.calibrationSamples.length === 0) {
                alert('Calibration failed: No data collected');
                return;
            }

            // Calculate average
            const sum = this.calibrationSamples.reduce((a, b) => a + b, 0);
            this.baseline = sum / this.calibrationSamples.length;

            // Dynamically adjust thresholds
            this.THRESHOLD_GOOD = this.baseline - 0.02;
            this.THRESHOLD_BAD = this.baseline - 0.05;

            alert(`Calibration complete!\n\n` +
                  `Personal baseline: ${this.baseline.toFixed(4)}\n` +
                  `Good threshold: >= ${this.THRESHOLD_GOOD.toFixed(4)}\n` +
                  `Forward threshold: <= ${this.THRESHOLD_BAD.toFixed(4)}\n\n` +
                  `System will detect based on your personal baseline.`);

            this.updateStatus('Detecting (Calibrated)', 'active');
        }, 5000);
    }

    onPoseResults(results) {
        if (!results.poseLandmarks) {
            this.updateStatus('No person detected', 'warning');
            this.distanceDisplay.textContent = '--';
            return;
        }

        // Clear canvas
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

        // Draw skeleton
        this.drawPose(results.poseLandmarks);

        // Analyze posture
        this.analyzePosture(results.poseLandmarks);

        this.canvasCtx.restore();
    }

    analyzePosture(landmarks) {
        // Key point indices
        const LEFT_EAR = 7;
        const RIGHT_EAR = 8;
        const LEFT_SHOULDER = 11;
        const RIGHT_SHOULDER = 12;

        const leftEar = landmarks[LEFT_EAR];
        const rightEar = landmarks[RIGHT_EAR];
        const leftShoulder = landmarks[LEFT_SHOULDER];
        const rightShoulder = landmarks[RIGHT_SHOULDER];

        // Check key point visibility
        if (!leftEar || !rightEar || !leftShoulder || !rightShoulder) {
            this.updateStatus('Key points not visible', 'warning');
            return;
        }

        if (leftEar.visibility < 0.5 || rightEar.visibility < 0.5 ||
            leftShoulder.visibility < 0.5 || rightShoulder.visibility < 0.5) {
            this.updateStatus('Low key point confidence', 'warning');
            return;
        }

        // ========== Core Algorithm: Ear-Shoulder Vertical Distance ==========

        // 1. Calculate midpoints
        const earMidY = (leftEar.y + rightEar.y) / 2;
        const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

        // 2. Calculate vertical distance
        const verticalDistance = shoulderMidY - earMidY;

        this.currentDistance = verticalDistance;

        // If calibrating, record sample
        if (this.isCalibrating) {
            this.calibrationSamples.push(verticalDistance);
        }

        // 3. Determine posture status
        let status = 'unknown';
        if (verticalDistance >= this.THRESHOLD_GOOD) {
            status = 'good';
        } else if (verticalDistance <= this.THRESHOLD_BAD) {
            status = 'bad';
        } else {
            status = 'mild';
        }

        this.currentStatus = status;

        // Update display
        this.distanceDisplay.textContent = verticalDistance.toFixed(4);
        this.distanceDisplay.className = 'metric-value';

        if (status === 'bad') {
            this.distanceDisplay.classList.add('danger');
        } else if (status === 'mild') {
            this.distanceDisplay.classList.add('warning');
        }

        this.thresholdDisplay.textContent =
            `Good: ≥${this.THRESHOLD_GOOD.toFixed(2)} | Forward: ≤${this.THRESHOLD_BAD.toFixed(2)}`;

        // Handle duration and warning
        const now = Date.now();
        if (status === 'bad') {
            if (this.badPostureStartTime === null) {
                this.badPostureStartTime = now;
            }
            this.badPostureDuration = now - this.badPostureStartTime;

            const durationSec = Math.floor(this.badPostureDuration / 1000);
            this.durationDisplay.textContent = `${durationSec}s`;

            if (this.badPostureDuration >= this.WARNING_DURATION) {
                this.warningOverlay.classList.add('show');
                this.updateStatus('Forward head posture detected!', 'warning');

                // Play alert sound
                this.playBeep();
            } else {
                this.warningOverlay.classList.remove('show');
                this.updateStatus('Posture deviation...', 'active');
            }
        } else if (status === 'mild') {
            this.badPostureStartTime = null;
            this.badPostureDuration = 0;
            this.durationDisplay.textContent = '0s';
            this.warningOverlay.classList.remove('show');
            this.updateStatus('Mild forward lean', 'active');
        } else {
            this.badPostureStartTime = null;
            this.badPostureDuration = 0;
            this.durationDisplay.textContent = '0s';
            this.warningOverlay.classList.remove('show');
            this.updateStatus('Good posture', 'active');
        }

        // Draw debug info on canvas
        this.drawDebugInfo(landmarks, verticalDistance, status);
    }

    drawPose(landmarks) {
        const w = this.canvasElement.width;
        const h = this.canvasElement.height;

        // Draw skeleton connections
        const connections = [
            [11, 12], // Shoulders
            [11, 13], [13, 15], // Left arm
            [12, 14], [14, 16], // Right arm
            [11, 23], [12, 24], [23, 24], // Torso
            [0, 11], [0, 12],  // Nose to shoulders
            [7, 11], [8, 12],  // Ears to shoulders
        ];

        this.canvasCtx.strokeStyle = '#00ff00';
        this.canvasCtx.lineWidth = 2;

        connections.forEach(([start, end]) => {
            const startPoint = landmarks[start];
            const endPoint = landmarks[end];

            if (startPoint && endPoint &&
                startPoint.visibility > 0.5 && endPoint.visibility > 0.5) {
                this.canvasCtx.beginPath();
                this.canvasCtx.moveTo(startPoint.x * w, startPoint.y * h);
                this.canvasCtx.lineTo(endPoint.x * w, endPoint.y * h);
                this.canvasCtx.stroke();
            }
        });

        // Draw key points (ears and shoulders highlighted)
        const keyPoints = [7, 8, 11, 12]; // Ears and shoulders
        keyPoints.forEach(idx => {
            const landmark = landmarks[idx];
            if (landmark && landmark.visibility > 0.5) {
                this.canvasCtx.beginPath();
                this.canvasCtx.arc(landmark.x * w, landmark.y * h, 10, 0, 2 * Math.PI);
                this.canvasCtx.fillStyle = '#ffff00';
                this.canvasCtx.fill();
                this.canvasCtx.strokeStyle = '#ff0000';
                this.canvasCtx.lineWidth = 2;
                this.canvasCtx.stroke();
            }
        });
    }

    drawDebugInfo(landmarks, distance, status) {
        const w = this.canvasElement.width;
        const h = this.canvasElement.height;

        // Calculate ear and shoulder midpoints
        const leftEar = landmarks[7];
        const rightEar = landmarks[8];
        const leftShoulder = landmarks[11];
        const rightShoulder = landmarks[12];

        const earMidX = (leftEar.x + rightEar.x) / 2 * w;
        const earMidY = (leftEar.y + rightEar.y) / 2 * h;
        const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2 * w;
        const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2 * h;

        // Draw vertical distance line
        this.canvasCtx.strokeStyle = status === 'bad' ? '#ff0000' :
                                      status === 'mild' ? '#ff9900' : '#00ff00';
        this.canvasCtx.lineWidth = 3;
        this.canvasCtx.setLineDash([10, 5]);
        this.canvasCtx.beginPath();
        this.canvasCtx.moveTo(earMidX, earMidY);
        this.canvasCtx.lineTo(earMidX, shoulderMidY);
        this.canvasCtx.stroke();
        this.canvasCtx.setLineDash([]);

        // Draw midpoint markers
        this.canvasCtx.beginPath();
        this.canvasCtx.arc(earMidX, earMidY, 8, 0, 2 * Math.PI);
        this.canvasCtx.fillStyle = '#00ffff';
        this.canvasCtx.fill();

        this.canvasCtx.beginPath();
        this.canvasCtx.arc(shoulderMidX, shoulderMidY, 8, 0, 2 * Math.PI);
        this.canvasCtx.fillStyle = '#ff00ff';
        this.canvasCtx.fill();

        // Draw distance text
        this.canvasCtx.fillStyle = status === 'bad' ? '#ff0000' :
                                    status === 'mild' ? '#ff9900' : '#00ff00';
        this.canvasCtx.font = 'bold 20px Arial';
        this.canvasCtx.fillText(
            `Distance: ${distance.toFixed(4)}`,
            earMidX + 20,
            (earMidY + shoulderMidY) / 2
        );
    }

    updateStatus(text, state) {
        this.statusText.textContent = text;
        this.statusDot.className = 'status-dot';

        if (state === 'active' || state === 'calibrating') {
            this.statusDot.classList.add('active');
        } else if (state === 'warning') {
            this.statusDot.classList.add('warning');
        }
    }
}

// Initialize app
const app = new PostureDetectionV2();

console.log('Posture Detection v2.0 loaded');
console.log('Algorithm: Ear-Shoulder Vertical Distance Method');
console.log('Thresholds: Good >= 0.35, Forward <= 0.32');
console.log('Based on real data analysis');
