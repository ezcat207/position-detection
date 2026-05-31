// 姿势检测实验版 - 多方案对比
class PostureDetectionExperiment {
    constructor() {
        // DOM 元素
        this.videoElement = document.getElementById('videoElement');
        this.canvasElement = document.getElementById('canvasElement');
        this.canvasCtx = this.canvasElement.getContext('2d');

        this.statusDot = document.getElementById('statusDot');
        this.statusText = document.getElementById('statusText');
        this.warningOverlay = document.getElementById('warningOverlay');

        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.calibrateBtn = document.getElementById('calibrateBtn');

        // 状态变量
        this.isRunning = false;
        this.pose = null;
        this.camera = null;

        // 四种检测方案的基线数据
        this.baselines = {
            method1: null,  // 鼻子-肩膀水平距离
            method2: null,  // 耳朵-肩膀-垂直线角度
            method3: null,  // 鼻子垂直位移（Y坐标）
            method4: null,  // 耳朵-鼻子-肩膀角度
        };

        // 当前检测结果
        this.currentResults = {
            method1: { angle: 0, status: 'good', description: '水平距离法' },
            method2: { angle: 0, status: 'good', description: '耳肩角度法' },
            method3: { angle: 0, status: 'good', description: '垂直位移法' },
            method4: { angle: 0, status: 'good', description: '头颈角度法' },
        };

        // 警告状态
        this.badPostureStartTime = null;
        this.WARNING_DURATION = 3000;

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

        // 记录所有方案的当前值作为基线
        this.baselines = {
            method1: this.currentResults.method1.rawValue,
            method2: this.currentResults.method2.rawValue,
            method3: this.currentResults.method3.rawValue,
            method4: this.currentResults.method4.rawValue,
        };

        console.log('校准完成，基线数据:', this.baselines);
        alert('校准完成！\n\n' +
              '方案1 基线: ' + (this.baselines.method1?.toFixed(1) || 'N/A') + '\n' +
              '方案2 基线: ' + (this.baselines.method2?.toFixed(1) || 'N/A') + '\n' +
              '方案3 基线: ' + (this.baselines.method3?.toFixed(1) || 'N/A') + '\n' +
              '方案4 基线: ' + (this.baselines.method4?.toFixed(1) || 'N/A')
        );
    }

    onPoseResults(results) {
        if (!results.poseLandmarks) {
            this.updateStatus('未检测到人体', 'warning');
            return;
        }

        // 清空画布
        this.canvasCtx.save();
        this.canvasCtx.clearRect(0, 0, this.canvasElement.width, this.canvasElement.height);

        // 绘制骨架
        this.drawPose(results.poseLandmarks);

        // 运行所有检测方案
        this.runAllMethods(results.poseLandmarks);

        // 更新UI显示
        this.updateDisplay();

        this.canvasCtx.restore();
    }

    runAllMethods(landmarks) {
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
            return;
        }

        // 计算肩膀中点
        const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
        const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

        // 计算耳朵中点（如果可见）
        let earMidX = null, earMidY = null;
        if (leftEar && rightEar && leftEar.visibility > 0.5 && rightEar.visibility > 0.5) {
            earMidX = (leftEar.x + rightEar.x) / 2;
            earMidY = (leftEar.y + rightEar.y) / 2;
        }

        // ========== 方案 1: 鼻子-肩膀水平距离法 ==========
        const horizontalDist = Math.abs(nose.x - shoulderMidX);
        const verticalDist = Math.abs(shoulderMidY - nose.y);
        const method1Angle = Math.atan2(horizontalDist, verticalDist) * (180 / Math.PI);

        let method1Effective = method1Angle;
        if (this.baselines.method1 !== null) {
            method1Effective = method1Angle - this.baselines.method1;
        }

        this.currentResults.method1 = {
            rawValue: method1Angle,
            angle: method1Effective,
            status: this.classifyPosture(method1Effective),
            description: '水平距离法',
            detail: `水平距离: ${(horizontalDist * 100).toFixed(1)}cm, 垂直距离: ${(verticalDist * 100).toFixed(1)}cm`
        };

        // ========== 方案 2: 耳朵-肩膀角度法 ==========
        if (earMidX !== null && earMidY !== null) {
            // 计算耳朵相对肩膀的前倾角度
            const earShoulderHorizontal = earMidX - shoulderMidX;
            const earShoulderVertical = shoulderMidY - earMidY;
            const method2Angle = Math.atan2(earShoulderHorizontal, earShoulderVertical) * (180 / Math.PI);

            let method2Effective = method2Angle;
            if (this.baselines.method2 !== null) {
                method2Effective = method2Angle - this.baselines.method2;
            }

            this.currentResults.method2 = {
                rawValue: method2Angle,
                angle: method2Effective,
                status: this.classifyPosture(method2Effective),
                description: '耳肩角度法',
                detail: `耳朵偏移: ${(earShoulderHorizontal * 100).toFixed(1)}cm`
            };
        }

        // ========== 方案 3: 鼻子垂直位移法 ==========
        // 计算鼻子相对肩膀的垂直位置变化
        const noseYRelative = nose.y - shoulderMidY;

        let method3Value = 0;
        if (this.baselines.method3 !== null) {
            // 计算相对基线的变化（低头时鼻子会下移，Y值增大）
            method3Value = (noseYRelative - this.baselines.method3) * 100; // 转换为百分比
        }

        this.currentResults.method3 = {
            rawValue: noseYRelative,
            angle: method3Value,
            status: this.classifyPosture(Math.abs(method3Value) * 20), // 放大系数以匹配角度阈值
            description: '垂直位移法',
            detail: `Y坐标变化: ${method3Value.toFixed(1)}%`,
            unit: '%'
        };

        // ========== 方案 4: 头颈角度法（鼻子-耳朵-肩膀）==========
        if (earMidX !== null && earMidY !== null) {
            // 计算鼻子相对耳朵的前倾程度
            const noseEarHorizontal = nose.x - earMidX;
            const noseEarVertical = earMidY - nose.y;
            const method4Angle = Math.atan2(noseEarHorizontal, noseEarVertical) * (180 / Math.PI);

            let method4Effective = method4Angle;
            if (this.baselines.method4 !== null) {
                method4Effective = method4Angle - this.baselines.method4;
            }

            this.currentResults.method4 = {
                rawValue: method4Angle,
                angle: method4Effective,
                status: this.classifyPosture(method4Effective),
                description: '头颈角度法',
                detail: `鼻耳水平距离: ${(noseEarHorizontal * 100).toFixed(1)}cm`
            };
        }
    }

    classifyPosture(angle) {
        const absAngle = Math.abs(angle);
        if (absAngle > 25) return 'severe';
        if (absAngle > 15) return 'mild';
        return 'good';
    }

    updateDisplay() {
        // 创建综合状态表
        const resultsHtml = `
            <div class="experiment-results">
                <table class="results-table">
                    <thead>
                        <tr>
                            <th>方案</th>
                            <th>描述</th>
                            <th>原始值</th>
                            <th>校准后</th>
                            <th>状态</th>
                            <th>详细信息</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${Object.entries(this.currentResults).map(([key, result]) => {
                            const statusClass = result.status === 'good' ? 'status-good' :
                                              result.status === 'mild' ? 'status-mild' : 'status-severe';
                            const statusText = result.status === 'good' ? '✅ 正常' :
                                             result.status === 'mild' ? '⚠️ 轻微' : '❌ 严重';
                            const unit = result.unit || '°';

                            return `
                                <tr class="${statusClass}">
                                    <td><strong>${key.toUpperCase()}</strong></td>
                                    <td>${result.description}</td>
                                    <td>${result.rawValue?.toFixed(1) || 'N/A'}${unit}</td>
                                    <td><strong>${result.angle?.toFixed(1) || 'N/A'}${unit}</strong></td>
                                    <td>${statusText}</td>
                                    <td class="detail">${result.detail || ''}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;

        // 更新或创建结果显示区域
        let resultsContainer = document.getElementById('experimentResults');
        if (!resultsContainer) {
            resultsContainer = document.createElement('div');
            resultsContainer.id = 'experimentResults';
            document.querySelector('.controls').insertAdjacentElement('afterend', resultsContainer);
        }
        resultsContainer.innerHTML = resultsHtml;

        // 判断是否需要警告（任一方案检测到严重低头）
        const hasSevere = Object.values(this.currentResults).some(r => r.status === 'severe');
        const now = Date.now();

        if (hasSevere) {
            if (this.badPostureStartTime === null) {
                this.badPostureStartTime = now;
            }
            const duration = now - this.badPostureStartTime;

            if (duration >= this.WARNING_DURATION) {
                this.warningOverlay.classList.add('show');
                this.updateStatus('检测到低头姿势！', 'warning');
            } else {
                this.warningOverlay.classList.remove('show');
                this.updateStatus('姿势偏差...', 'active');
            }
        } else {
            this.badPostureStartTime = null;
            this.warningOverlay.classList.remove('show');
            this.updateStatus('姿势良好', 'active');
        }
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
            [7, 11],  // 左耳到左肩
            [8, 12],  // 右耳到右肩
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

        // 绘制关键点（增加耳朵）
        [0, 7, 8, 11, 12, 23, 24].forEach(index => {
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

        // 绘制辅助线：鼻子到肩膀中点的垂直参考线
        const nose = landmarks[0];
        const leftShoulder = landmarks[11];
        const rightShoulder = landmarks[12];

        if (nose && leftShoulder && rightShoulder &&
            nose.visibility > 0.5 && leftShoulder.visibility > 0.5 && rightShoulder.visibility > 0.5) {

            const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
            const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;

            // 画垂直参考线
            this.canvasCtx.strokeStyle = 'rgba(255, 255, 0, 0.5)';
            this.canvasCtx.lineWidth = 2;
            this.canvasCtx.setLineDash([10, 5]);
            this.canvasCtx.beginPath();
            this.canvasCtx.moveTo(shoulderMidX * this.canvasElement.width, 0);
            this.canvasCtx.lineTo(shoulderMidX * this.canvasElement.width, this.canvasElement.height);
            this.canvasCtx.stroke();
            this.canvasCtx.setLineDash([]);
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
const app = new PostureDetectionExperiment();

console.log('姿势检测实验版已加载 - 多方案对比模式');
