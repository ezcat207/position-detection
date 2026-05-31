// 声音效果库 - 支持多种提示音

class SoundEffects {
    constructor() {
        this.audioContext = null;
        this.enabled = true;
        this.currentSound = 'beep'; // 默认声音
        this.lastPlayTime = 0;
        this.minInterval = 5000; // 最小间隔 5 秒
    }

    // 初始化 AudioContext
    initAudio() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        return this.audioContext;
    }

    // 播放选定的声音
    play() {
        if (!this.enabled) return;

        // 限制播放频率
        const now = Date.now();
        if (now - this.lastPlayTime < this.minInterval) {
            return;
        }
        this.lastPlayTime = now;

        // 根据选择的声音类型播放
        switch (this.currentSound) {
            case 'beep':
                this.playBeep();
                break;
            case 'duck':
                this.playDuck();
                break;
            case 'alarm':
                this.playAlarm();
                break;
            case 'ding':
                this.playDing();
                break;
            case 'sheep':
                this.playSheep();
                break;
            case 'cat':
                this.playCat();
                break;
            case 'dog':
                this.playDog();
                break;
            default:
                this.playBeep();
        }
    }

    // 1. 标准 Beep 音
    playBeep() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);

            oscillator.frequency.value = 800;
            oscillator.type = 'sine';

            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.3, now + 0.01);
            gainNode.gain.linearRampToValueAtTime(0, now + 0.15);

            oscillator.start(now);
            oscillator.stop(now + 0.15);

            console.log('🔊 Beep');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 2. 鸭子叫声（模拟）
    playDuck() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            // 鸭子叫是快速的频率下降
            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);

            oscillator.type = 'sawtooth'; // 锯齿波，模拟嘎嘎声

            // 频率快速下降（400 → 200 Hz）
            oscillator.frequency.setValueAtTime(400, now);
            oscillator.frequency.exponentialRampToValueAtTime(200, now + 0.1);

            // 音量包络
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.4, now + 0.01);
            gainNode.gain.linearRampToValueAtTime(0.3, now + 0.05);
            gainNode.gain.linearRampToValueAtTime(0, now + 0.15);

            oscillator.start(now);
            oscillator.stop(now + 0.15);

            // 第二声（嘎嘎）
            setTimeout(() => {
                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.connect(gain2);
                gain2.connect(ctx.destination);

                const t = ctx.currentTime;
                osc2.type = 'sawtooth';
                osc2.frequency.setValueAtTime(400, t);
                osc2.frequency.exponentialRampToValueAtTime(200, t + 0.1);

                gain2.gain.setValueAtTime(0, t);
                gain2.gain.linearRampToValueAtTime(0.35, t + 0.01);
                gain2.gain.linearRampToValueAtTime(0, t + 0.15);

                osc2.start(t);
                osc2.stop(t + 0.15);
            }, 150);

            console.log('🦆 Quack!');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 3. 警报声
    playAlarm() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            // 双音调警报（交替 600Hz 和 800Hz）
            const durations = [0.15, 0.15, 0.15];
            const frequencies = [600, 800, 600];

            frequencies.forEach((freq, i) => {
                const startTime = now + i * 0.18;
                const oscillator = ctx.createOscillator();
                const gainNode = ctx.createGain();

                oscillator.connect(gainNode);
                gainNode.connect(ctx.destination);

                oscillator.frequency.value = freq;
                oscillator.type = 'square'; // 方波，更刺耳

                gainNode.gain.setValueAtTime(0, startTime);
                gainNode.gain.linearRampToValueAtTime(0.25, startTime + 0.01);
                gainNode.gain.linearRampToValueAtTime(0, startTime + durations[i]);

                oscillator.start(startTime);
                oscillator.stop(startTime + durations[i]);
            });

            console.log('🚨 Alarm!');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 4. 叮咚声
    playDing() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            // 高音 Ding
            const oscillator1 = ctx.createOscillator();
            const gainNode1 = ctx.createGain();

            oscillator1.connect(gainNode1);
            gainNode1.connect(ctx.destination);

            oscillator1.frequency.value = 1200;
            oscillator1.type = 'sine';

            gainNode1.gain.setValueAtTime(0, now);
            gainNode1.gain.linearRampToValueAtTime(0.3, now + 0.01);
            gainNode1.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

            oscillator1.start(now);
            oscillator1.stop(now + 0.3);

            // 低音 Dong
            setTimeout(() => {
                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.connect(gain2);
                gain2.connect(ctx.destination);

                const t = ctx.currentTime;
                osc2.frequency.value = 900;
                osc2.type = 'sine';

                gain2.gain.setValueAtTime(0, t);
                gain2.gain.linearRampToValueAtTime(0.3, t + 0.01);
                gain2.gain.exponentialRampToValueAtTime(0.01, t + 0.4);

                osc2.start(t);
                osc2.stop(t + 0.4);
            }, 100);

            console.log('🔔 Ding-Dong!');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 5. 羊叫声
    playSheep() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            // 羊叫："咩~"，长音，频率较低，带颤音
            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);

            oscillator.type = 'triangle'; // 三角波，比较柔和

            // 频率变化：300Hz → 350Hz → 280Hz（模拟咩~的拖尾）
            oscillator.frequency.setValueAtTime(300, now);
            oscillator.frequency.linearRampToValueAtTime(350, now + 0.1);
            oscillator.frequency.linearRampToValueAtTime(280, now + 0.4);

            // 音量包络（长拖尾）
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.35, now + 0.05);
            gainNode.gain.linearRampToValueAtTime(0.3, now + 0.15);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.5);

            oscillator.start(now);
            oscillator.stop(now + 0.5);

            console.log('🐑 Baa~');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 6. 猫叫声
    playCat() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            // 猫叫："喵~"，高音，快速
            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);

            oscillator.type = 'sine'; // 正弦波，尖锐

            // 频率变化：600Hz → 900Hz → 700Hz（模拟喵~）
            oscillator.frequency.setValueAtTime(600, now);
            oscillator.frequency.linearRampToValueAtTime(900, now + 0.08);
            oscillator.frequency.linearRampToValueAtTime(700, now + 0.25);

            // 音量包络（快速淡出）
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(0.3, now + 0.02);
            gainNode.gain.linearRampToValueAtTime(0.25, now + 0.1);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

            oscillator.start(now);
            oscillator.stop(now + 0.3);

            // 添加颤音效果（模拟猫的抖音）
            setTimeout(() => {
                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.connect(gain2);
                gain2.connect(ctx.destination);

                const t = ctx.currentTime;
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(650, t);
                osc2.frequency.linearRampToValueAtTime(720, t + 0.05);

                gain2.gain.setValueAtTime(0, t);
                gain2.gain.linearRampToValueAtTime(0.15, t + 0.01);
                gain2.gain.exponentialRampToValueAtTime(0.01, t + 0.08);

                osc2.start(t);
                osc2.stop(t + 0.08);
            }, 100);

            console.log('🐱 Meow~');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 7. 狗叫声
    playDog() {
        try {
            const ctx = this.initAudio();
            const now = ctx.currentTime;

            // 狗叫："汪汪"，双音，短促有力
            const frequencies = [250, 280]; // 两声汪汪
            const durations = [0.12, 0.12];

            frequencies.forEach((freq, i) => {
                const startTime = now + i * 0.18;
                const oscillator = ctx.createOscillator();
                const gainNode = ctx.createGain();

                oscillator.connect(gainNode);
                gainNode.connect(ctx.destination);

                oscillator.type = 'sawtooth'; // 锯齿波，粗糙有力

                // 频率略微下降（模拟汪的尾音）
                oscillator.frequency.setValueAtTime(freq, startTime);
                oscillator.frequency.exponentialRampToValueAtTime(freq * 0.8, startTime + durations[i]);

                // 音量包络（快速起伏）
                gainNode.gain.setValueAtTime(0, startTime);
                gainNode.gain.linearRampToValueAtTime(0.4, startTime + 0.02);
                gainNode.gain.linearRampToValueAtTime(0.3, startTime + 0.05);
                gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + durations[i]);

                oscillator.start(startTime);
                oscillator.stop(startTime + durations[i]);
            });

            console.log('🐕 Woof woof!');
        } catch (error) {
            console.error('播放失败:', error);
        }
    }

    // 设置声音类型
    setSoundType(type) {
        this.currentSound = type;
        console.log('🎵 声音切换为:', type);
    }

    // 开关声音
    setEnabled(enabled) {
        this.enabled = enabled;
        console.log(enabled ? '🔊 声音已开启' : '🔇 声音已关闭');
    }

    // 测试播放（用于预览）
    test() {
        // 临时允许快速播放，用于测试
        const originalInterval = this.minInterval;
        this.minInterval = 0;
        this.play();
        this.minInterval = originalInterval;
    }
}
