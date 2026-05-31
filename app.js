// 姿势检测应用主逻辑
class PostureDetectionApp {
    constructor() {
        // DOM 元素
        this.videoElement = document.getElementById('videoElement');
        this.canvasElement = document.getElementById('canvasElement');
        this.canvasCtx = this.canvasElement.getContext('2d');

        this.statusDot = document.getElementById('statusDot');
        this.statusText = document.getElementById('statusText');
        this.neckAngleDisplay = document.getElementById('neckAngle');
        this.durationDisplay = document.getElementById('duration');
        this.warningOverlay = document.getElementById('warningOverlay');

        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.calibrateBtn = document.getElementById('calibrateBtn');

        // 状态变量
        this.isRunning = false;
        this.pose = null;
        this.camera = null;

        // 检测参数
        this.ANGLE_THRESHOLD_MILD = 15;      // 轻微低头阈值
        this.ANGLE_THRESHOLD_SEVERE = 25;     // 严重低头阈值
        this.WARNING_DURATION = 3000;         // 警告触发时间（毫秒）

        // 姿势状态
        this.currentAngle = 0;
        this.badPostureStartTime = null;
        this.badPostureDuration = 0;
        this.baseline = null;  // 校准基线

        // 绑定事件
        this.startBtn.addEventListener('click', () => this.start());
        this.stopBtn.addEventListener('click', () => this.stop());
        this.calibrateBtn.addEventListener('click', () => this.calibrate());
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
                modelComplexity: 1,
                smoothLandmarks: true,
                enableSegmentation: false,
                smoothSegmentation: false,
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

        // 记录当前姿势作为基线
        if (this.currentAngle !== null) {
            this.baseline = this.currentAngle;
            alert(`校准完成！基线角度: ${this.baseline.toFixed(1)}°\n\n请保持此姿势作为标准坐姿。`);
        }
    }

    onPoseResults(results) {
        if (!results.poseLandmarks) {
            this.updateStatus('未检测到人体', 'warning');
            return;
        }

        // 清空画布
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

        // 绘制视频帧（可选，如果想看到视频背景）
        // this.canvasCtx.drawImage(results.image, 0, 0, this.canvasElement.width, this.canvasElement.height);

        // 绘制骨架
        this.drawPose(results.poseLandmarks);

        // 计算姿势指标
        this.analyzePosture(results.poseLandmarks);

        this.canvasCtx.restore();
    }

    drawPose(landmarks) {
        // 绘制关键点连接
        const connections = [
            [11, 12], // 肩膀
            [11, 13], // 左臂
            [13, 15], // 左前臂
            [12, 14], // 右臂
            [14, 16], // 右前臂
            [11, 23], // 左躯干
            [12, 24], // 右躯干
            [23, 24], // 髋部
            [0, 11],  // 鼻子到左肩
            [0, 12],  // 鼻子到右肩
        ];

        this.canvasCtx.lineWidth = 3;
        this.canvasCtx.strokeStyle = '#00ff00';

        connections.forEach(([start, end]) => {
            const startPoint = landmarks[start];
            const endPoint = landmarks[end];

            if (startPoint && endPoint && startPoint.visibility > 0.5 && endPoint.visibility > 0.5) {
                this.canvasCtx.beginPath();
                this.canvasCtx.moveTo(
                    startPoint.x * this.canvasElement.width,
                    startPoint.y * this.canvasElement.height
                );
                this.canvasCtx.lineTo(
                    endPoint.x * this.canvasElement.width,
                    endPoint.y * this.canvasElement.height
                );
                this.canvasCtx.stroke();
            }
        });

        // 绘制关键点
        [0, 11, 12, 23, 24].forEach(index => {
            const landmark = landmarks[index];
            if (landmark && landmark.visibility > 0.5) {
                this.canvasCtx.beginPath();
                this.canvasCtx.arc(
                    landmark.x * this.canvasElement.width,
                    landmark.y * this.canvasElement.height,
                    8,
                    0,
                    2 * Math.PI
                );
                this.canvasCtx.fillStyle = '#ff0000';
                this.canvasCtx.fill();
            }
        });
    }

    analyzePosture(landmarks) {
        // 关键点索引
        const NOSE = 0;
        const LEFT_EAR = 7;
        const RIGHT_EAR = 8;
        const LEFT_SHOULDER = 11;
        const RIGHT_SHOULDER = 12;
        const LEFT_HIP = 23;
        const RIGHT_HIP = 24;

        const nose = landmarks[NOSE];
        const leftEar = landmarks[LEFT_EAR];
        const rightEar = landmarks[RIGHT_EAR];
        const leftShoulder = landmarks[LEFT_SHOULDER];
        const rightShoulder = landmarks[RIGHT_SHOULDER];
        const leftHip = landmarks[LEFT_HIP];
        const rightHip = landmarks[RIGHT_HIP];

        // 检查关键点可见性
        if (!nose || !leftShoulder || !rightShoulder ||
            nose.visibility < 0.5 || leftShoulder.visibility < 0.5 || rightShoulder.visibility < 0.5) {
            this.updateStatus('姿势不完整，请调整位置', 'warning');
            return;
        }

        // 计算肩膀中点
        const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
        const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

        // 计算头部前倾角度
        // 方法1: 使用鼻子和肩膀的垂直/水平距离
        const horizontalDist = Math.abs(nose.x - shoulderMidX);
        const verticalDist = Math.abs(shoulderMidY - nose.y);

        // 计算角度 (相对垂直线的偏移角度)
        const angle = Math.atan2(horizontalDist, verticalDist) * (180 / Math.PI);

        this.currentAngle = angle;

        // 如果有基线，则计算相对偏差
        let effectiveAngle = angle;
        if (this.baseline !== null) {
            effectiveAngle = angle - this.baseline;
        }

        // 更新显示
        this.neckAngleDisplay.textContent = `${effectiveAngle.toFixed(1)}°`;
        this.neckAngleDisplay.className = 'metric-value';

        // 判断姿势状态
        let postureStatus = 'good';
        if (effectiveAngle > this.ANGLE_THRESHOLD_SEVERE) {
            postureStatus = 'severe';
            this.neckAngleDisplay.classList.add('danger');
        } else if (effectiveAngle > this.ANGLE_THRESHOLD_MILD) {
            postureStatus = 'mild';
            this.neckAngleDisplay.classList.add('warning');
        }

        // 处理低头持续时间
        const now = Date.now();
        if (postureStatus === 'severe' || postureStatus === 'mild') {
            if (this.badPostureStartTime === null) {
                this.badPostureStartTime = now;
            }
            this.badPostureDuration = now - this.badPostureStartTime;

            const durationSec = Math.floor(this.badPostureDuration / 1000);
            this.durationDisplay.textContent = `${durationSec}s`;

            // 触发警告
            if (this.badPostureDuration >= this.WARNING_DURATION) {
                this.warningOverlay.classList.add('show');
                this.updateStatus(`检测到低头姿势 (${effectiveAngle.toFixed(1)}°)`, 'warning');
            } else {
                this.warningOverlay.classList.remove('show');
                this.updateStatus(`姿势偏差 (${effectiveAngle.toFixed(1)}°)`, 'active');
            }
        } else {
            this.badPostureStartTime = null;
            this.badPostureDuration = 0;
            this.durationDisplay.textContent = '0s';
            this.warningOverlay.classList.remove('show');
            this.updateStatus('姿势良好', 'active');
        }
    }

    updateStatus(text, state) {
        this.statusText.textContent = text;
        this.statusDot.className = 'status-dot';

        if (state === 'active') {
            this.statusDot.classList.add('active');
        } else if (state === 'warning') {
            this.statusDot.classList.add('warning');
        }
    }
}

// 初始化应用
const app = new PostureDetectionApp();

// 调试信息
console.log('姿势检测应用已加载');
console.log('MediaPipe Pose 版本: 0.5.1675469404');
