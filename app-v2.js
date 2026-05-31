// 姿势检测 v2.0 - 基于真实数据分析
// 算法：耳朵-肩膀垂直距离法
// 数据来源：correct vs lean-forward 对比分析

class PostureDetectionV2 {
    constructor() {
        // DOM 元素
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

        // 状态变量
        this.isRunning = false;
        this.pose = null;
        this.camera = null;

        // 阈值设定（基于真实数据分析）
        this.THRESHOLD_GOOD = 0.35;      // >= 0.35 为正常坐姿
        this.THRESHOLD_BAD = 0.32;       // <= 0.32 为前倾
        this.WARNING_DURATION = 3000;    // 警告触发时间（毫秒）

        // 当前检测数据
        this.currentDistance = 0;
        this.currentStatus = 'unknown';
        this.badPostureStartTime = null;
        this.badPostureDuration = 0;

        // 校准数据（可选）
        this.baseline = null;
        this.calibrationSamples = [];
        this.isCalibrating = false;

        // 声音提醒（使用声音效果库）
        this.soundEffects = new SoundEffects();

        // 绑定事件
        this.startBtn.addEventListener('click', () => this.start());
        this.stopBtn.addEventListener('click', () => this.stop());
        this.calibrateBtn.addEventListener('click', () => this.calibrate());

        // 声音开关
        const soundToggle = document.getElementById('soundToggle');
        if (soundToggle) {
            soundToggle.addEventListener('change', (e) => {
                this.soundEffects.setEnabled(e.target.checked);
            });
        }

        // 声音类型选择
        const soundType = document.getElementById('soundType');
        if (soundType) {
            soundType.addEventListener('change', (e) => {
                this.soundEffects.setSoundType(e.target.value);
            });
        }

        // 试听按钮
        const testSoundBtn = document.getElementById('testSoundBtn');
        if (testSoundBtn) {
            testSoundBtn.addEventListener('click', () => {
                this.soundEffects.test();
            });
        }
    }

    // 播放提示音（使用声音效果库）
    playBeep() {
        this.soundEffects.play();
    }

    async start() {
        try {
            this.updateStatus('初始化摄像头...', 'loading');

            // 初始化 MediaPipe Pose
            this.pose = new Pose({
                locateFile: (file) => {
                    return `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`;
                }
            });

            this.pose.setOptions({
                modelComplexity: 2,  // 使用最高精度（与数据分析一致）
                smoothLandmarks: true,
                enableSegmentation: false,
                minDetectionConfidence: 0.5,
                minTrackingConfidence: 0.5
            });

            this.pose.onResults((results) => this.onPoseResults(results));

            // 启动摄像头
            const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: 1280,
                    height: 720,
                    facingMode: 'user'
                }
            });

            this.videoElement.srcObject = stream;
            await this.videoElement.play();

            // 设置 canvas 尺寸
            this.canvasElement.width = this.videoElement.videoWidth;
            this.canvasElement.height = this.videoElement.videoHeight;

            // 启动检测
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
            this.updateStatus('检测中...', 'active');

        } catch (error) {
            console.error('启动失败:', error);
            this.updateStatus('启动失败: ' + error.message, 'error');
            alert('无法启动摄像头，请检查权限设置');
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
        this.updateStatus('已停止', 'idle');
        this.warningOverlay.classList.remove('show');
    }

    calibrate() {
        if (!this.isRunning) return;

        if (this.currentDistance === 0) {
            alert('请等待检测到姿势后再校准');
            return;
        }

        // 开始 5 秒校准采样
        this.isCalibrating = true;
        this.calibrationSamples = [];
        this.updateStatus('校准中...保持正常坐姿 5 秒', 'calibrating');

        setTimeout(() => {
            this.isCalibrating = false;

            if (this.calibrationSamples.length === 0) {
                alert('校准失败：未采集到数据');
                return;
            }

            // 计算平均值
            const sum = this.calibrationSamples.reduce((a, b) => a + b, 0);
            this.baseline = sum / this.calibrationSamples.length;

            // 动态调整阈值
            this.THRESHOLD_GOOD = this.baseline - 0.02;
            this.THRESHOLD_BAD = this.baseline - 0.05;

            alert(`校准完成！\n\n` +
                  `个人基线: ${this.baseline.toFixed(4)}\n` +
                  `正常阈值: >= ${this.THRESHOLD_GOOD.toFixed(4)}\n` +
                  `前倾阈值: <= ${this.THRESHOLD_BAD.toFixed(4)}\n\n` +
                  `系统将基于你的个人基线进行检测。`);

            this.updateStatus('检测中（已校准）', 'active');
        }, 5000);
    }

    onPoseResults(results) {
        if (!results.poseLandmarks) {
            this.updateStatus('未检测到人体', 'warning');
            this.distanceDisplay.textContent = '--';
            return;
        }

        // 清空画布
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

        // 绘制骨架
        this.drawPose(results.poseLandmarks);

        // 分析姿势
        this.analyzePosture(results.poseLandmarks);

        this.canvasCtx.restore();
    }

    analyzePosture(landmarks) {
        // 关键点索引
        const LEFT_EAR = 7;
        const RIGHT_EAR = 8;
        const LEFT_SHOULDER = 11;
        const RIGHT_SHOULDER = 12;

        const leftEar = landmarks[LEFT_EAR];
        const rightEar = landmarks[RIGHT_EAR];
        const leftShoulder = landmarks[LEFT_SHOULDER];
        const rightShoulder = landmarks[RIGHT_SHOULDER];

        // 检查关键点可见性
        if (!leftEar || !rightEar || !leftShoulder || !rightShoulder) {
            this.updateStatus('关键点不可见', 'warning');
            return;
        }

        if (leftEar.visibility < 0.5 || rightEar.visibility < 0.5 ||
            leftShoulder.visibility < 0.5 || rightShoulder.visibility < 0.5) {
            this.updateStatus('关键点置信度低', 'warning');
            return;
        }

        // ========== 核心算法：耳朵-肩膀垂直距离法 ==========

        // 1. 计算中点
        const earMidY = (leftEar.y + rightEar.y) / 2;
        const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

        // 2. 计算垂直距离
        const verticalDistance = shoulderMidY - earMidY;

        this.currentDistance = verticalDistance;

        // 如果正在校准，记录样本
        if (this.isCalibrating) {
            this.calibrationSamples.push(verticalDistance);
        }

        // 3. 判定姿势状态
        let status = 'unknown';
        if (verticalDistance >= this.THRESHOLD_GOOD) {
            status = 'good';
        } else if (verticalDistance <= this.THRESHOLD_BAD) {
            status = 'bad';
        } else {
            status = 'mild';
        }

        this.currentStatus = status;

        // 更新显示
        this.distanceDisplay.textContent = verticalDistance.toFixed(4);
        this.distanceDisplay.className = 'metric-value';

        if (status === 'bad') {
            this.distanceDisplay.classList.add('danger');
        } else if (status === 'mild') {
            this.distanceDisplay.classList.add('warning');
        }

        this.thresholdDisplay.textContent =
            `正常: ≥${this.THRESHOLD_GOOD.toFixed(2)} | 前倾: ≤${this.THRESHOLD_BAD.toFixed(2)}`;

        // 处理持续时间和警告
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
                this.updateStatus('检测到头部前倾！', 'warning');

                // 播放提示音
                this.playBeep();
            } else {
                this.warningOverlay.classList.remove('show');
                this.updateStatus('姿势偏差...', 'active');
            }
        } else if (status === 'mild') {
            this.badPostureStartTime = null;
            this.badPostureDuration = 0;
            this.durationDisplay.textContent = '0s';
            this.warningOverlay.classList.remove('show');
            this.updateStatus('轻微前倾', 'active');
        } else {
            this.badPostureStartTime = null;
            this.badPostureDuration = 0;
            this.durationDisplay.textContent = '0s';
            this.warningOverlay.classList.remove('show');
            this.updateStatus('姿势良好', 'active');
        }

        // 在画布上绘制辅助信息
        this.drawDebugInfo(landmarks, verticalDistance, status);
    }

    drawPose(landmarks) {
        const w = this.canvasElement.width;
        const h = this.canvasElement.height;

        // 绘制骨架连接
        const connections = [
            [11, 12], // 肩膀
            [11, 13], [13, 15], // 左臂
            [12, 14], [14, 16], // 右臂
            [11, 23], [12, 24], [23, 24], // 躯干
            [0, 11], [0, 12],  // 鼻子到肩膀
            [7, 11], [8, 12],  // 耳朵到肩膀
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

        // 绘制关键点（耳朵和肩膀特别标记）
        const keyPoints = [7, 8, 11, 12]; // 耳朵和肩膀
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

        // 计算耳朵和肩膀中点
        const leftEar = landmarks[7];
        const rightEar = landmarks[8];
        const leftShoulder = landmarks[11];
        const rightShoulder = landmarks[12];

        const earMidX = (leftEar.x + rightEar.x) / 2 * w;
        const earMidY = (leftEar.y + rightEar.y) / 2 * h;
        const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2 * w;
        const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2 * h;

        // 绘制垂直距离线
        this.canvasCtx.strokeStyle = status === 'bad' ? '#ff0000' :
                                      status === 'mild' ? '#ff9900' : '#00ff00';
        this.canvasCtx.lineWidth = 3;
        this.canvasCtx.setLineDash([10, 5]);
        this.canvasCtx.beginPath();
        this.canvasCtx.moveTo(earMidX, earMidY);
        this.canvasCtx.lineTo(earMidX, shoulderMidY);
        this.canvasCtx.stroke();
        this.canvasCtx.setLineDash([]);

        // 绘制中点标记
        this.canvasCtx.beginPath();
        this.canvasCtx.arc(earMidX, earMidY, 8, 0, 2 * Math.PI);
        this.canvasCtx.fillStyle = '#00ffff';
        this.canvasCtx.fill();

        this.canvasCtx.beginPath();
        this.canvasCtx.arc(shoulderMidX, shoulderMidY, 8, 0, 2 * Math.PI);
        this.canvasCtx.fillStyle = '#ff00ff';
        this.canvasCtx.fill();

        // 绘制距离文本
        this.canvasCtx.fillStyle = status === 'bad' ? '#ff0000' :
                                    status === 'mild' ? '#ff9900' : '#00ff00';
        this.canvasCtx.font = 'bold 20px Arial';
        this.canvasCtx.fillText(
            `距离: ${distance.toFixed(4)}`,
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

// 初始化应用
const app = new PostureDetectionV2();

console.log('姿势检测 v2.0 已加载');
console.log('算法: 耳朵-肩膀垂直距离法');
console.log('阈值: 正常 >= 0.35, 前倾 <= 0.32');
console.log('基于真实数据分析');
