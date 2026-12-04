# SKILLBOX 动作视频素材任务包（交付 GrokBot 云电脑生成用）

> **好消息：4 张统一风格的首帧定妆图我已经先帮你直接生成并嵌进原型里了！**
> 位置都在 `/Users/linyi/.gemini/antigravity/scratch/skillbox-axon-app/assets/` 下：
> - `assets/robot-back-box.jpg`（对应 SHOT 01 贴盒接入 & 刷入页主图）
> - `assets/robot-pickup-coffee.jpg`（对应 SHOT 02 吧台接取咖啡）
> - `assets/robot-corridor-coffee.jpg`（对应 SHOT 03 走廊稳态端送 & 09:00 主执行画面）
> - `assets/robot-serve-guest.jpg`（对应 SHOT 04 门口奉客闭环）
> - `assets/robot-bust.jpg`（机器人选择头像卡）
>
> 你现在可以直接把这 4 张首帧图 + 下面对应的「图生视频提示词」直接交给 **GrokBot 云电脑**批量图生视频；生成的 4 个 MP4 按指定文件名放回 `assets/` 目录（`01-box-attach.mp4` ~ `04-guest-serve.mp4`），网页刷新即**自动切换为真视频播放，零代码改动**。

---

## 一、全局统一规范（发给 Glot Bot 时放最前面）

- **画面比例与格式**：`16:9`（推荐 `1280×720` 或 `1920×1080`），`MP4 (H.264)`，时长 `5s`，静音，结尾平稳便于循环播放。
- **主角机器人设定（4 镜必须统一）**：现代极简双臂人形服务机器人，哑光石墨灰机身配细腻银灰金属关节，无夸张科幻发光条，无任何第三方品牌 Logo。
- **外挂小盒子设定（核心道具）**：极简哑光黑圆角小方块控制器（约掌心三分之一大小，类似安克录音豆质感），磁吸贴附在机器人后背正中上方，表面仅有一颗极克制的微弱薰衣草紫（`#aa88ff`）呼吸指示灯。
- **光影与色调（适配纯黑 AXON 界面）**：暗调高级商业建筑摄影（low-key architectural lighting），深炭灰与暖暗木环境背景、局部精准轮廓光，低饱和度，确保嵌入纯黑页面时边缘自然融合、不刺眼。

---

## 二、4 组镜头清单与提示词

### SHOT 01 · 贴盒接入（硬件后装）
- **目标文件路径**：`assets/01-box-attach.mp4`
- **对应 APP 节点**：左侧第 1 张卡；云端完成训练并向 `BOX-A01` 刷入技能时高亮激活。
- **首帧图提示词（Image Prompt · 中文）**：
  > 极简暗调工业产品摄影，中近景背影镜头。现代办公大厅的深灰暗调光线下，一台哑光石墨灰极简双臂人形机器人背对镜头静立。一只人手正将一个掌心三分之一大小的哑光黑圆角极简硬件小盒子，轻轻贴附到机器人后背正中上方，小盒子中央有一颗微弱的薰衣草紫（#aa88ff）细小呼吸灯。浅景深，细腻金属与磨砂材质反光，电影级写实画面，无文字无Logo，16:9。
- **首帧图提示词（Image Prompt · EN）**：
  > Low-key architectural industrial photography, medium close-up from behind. Inside a sleek dark modern office lobby, a minimalist matte graphite-grey humanoid robot stands calmly facing away. A human hand gently magnetically attaches a compact matte-black rounded rectangular hardware pod (palm-sized, Anker-like precision industrial finish) onto the robot's upper back spine. A single subtle soft lavender (#aa88ff) micro LED indicator glows on the black pod. Shallow depth of field, refined matte metal textures, cinematic realism, clean dark shadows, no text, no logos, 16:9.
- **图生视频提示词（Video Prompt · 中文）**：
  > 镜头缓慢向前轻微推进。人手将哑光黑小盒子稳稳磁吸贴合在机器人后背，手指轻离画面；盒身贴合瞬间，中央微弱的薰衣草紫指示灯柔和呼吸点亮两次，机器人双肩极其克制地微调进入待命姿态。全程丝滑平稳、写实物理光影，无夸张特效，5秒。
- **图生视频提示词（Video Prompt · EN）**：
  > Slow subtle push-in camera movement. The human hand clicks the compact matte-black controller pod smoothly onto the robot's upper back and withdraws cleanly out of frame. Upon magnetic lock, the tiny lavender LED gently pulses twice, and the robot's shoulders make a tiny calm calibration micro-movement into ready stance. Smooth realistic motion, understated low-key lighting, no flashy sci-fi overlays, 5 seconds.

---

### SHOT 02 · 接取咖啡（技能准备与精准抓取）
- **目标文件路径**：`assets/02-coffee-pickup.mp4`
- **对应 APP 节点**：左侧第 2 张卡；云端训练阶段预览与抓取细节核对。
- **首帧图提示词（Image Prompt · 中文）**：
  > 暗调现代极简咖啡吧台，中近景侧拍。同一台哑光石墨灰极简双臂人形机器人站在深色石材吧台前，灵巧机械双手正稳稳托起一只哑光黑托盘，托盘上放着一只带精致拉花的温热陶瓷咖啡杯，杯口升起极淡的热气。暗调暖侧光勾勒出金属关节与咖啡杯轮廓，电影级写实商业摄影，无文字无Logo，16:9。
- **首帧图提示词（Image Prompt · EN）**：
  > Low-key modern minimalist coffee bar, medium side-angle shot. The same matte graphite-grey minimalist humanoid robot stands at a dark stone counter, its articulated hands steadily lifting a matte black serving tray holding a warm ceramic coffee cup with crisp latte art and faint rising steam. Moody warm key light rim-lighting the robot's joints and ceramic cup against deep charcoal shadows, photorealistic commercial cinematography, no text, no logos, 16:9.
- **图生视频提示词（Video Prompt · 中文）**：
  > 固定轻微平移镜头。机器人双手极度平稳地将放着拉花陶瓷咖啡杯的托盘从深色吧台轻轻端起，手指与腕部微调保持绝对水平，咖啡液面丝毫不晃动，缕缕细微热气缓慢上升。动作自然克制、无机械卡顿，5秒。
- **图生视频提示词（Video Prompt · EN）**：
  > Gentle slow lateral camera slide. The robot's hands smoothly lift the black tray with the latte-art ceramic coffee cup off the dark stone counter, wrists micro-stabilizing to keep the tray perfectly level. The coffee surface remains completely still while delicate wisps of steam rise slowly. Fluid natural robotics motion, photorealistic lighting, 5 seconds.

---

### SHOT 03 · 稳态端送（主执行镜头 · 核心演示视频）
- **目标文件路径**：`assets/03-coffee-carry.mp4`
- **对应 APP 节点**：左侧第 3 张卡；**次日 09:00 进入执行态时默认自动弹出播放的主镜头**。
- **首帧图提示词（Image Prompt · 中文）**：
  > 电影感平滑侧后跟拍，中景。清晨 9 点的暗调极简科技公司走廊，落地窗透进克制的冷暖晨光。同一台哑光石墨灰人形机器人正稳稳端着托盘与热咖啡向前行走，托盘绝对平稳，机器人后背上方清晰可见那颗贴附着的哑光黑小盒子，微弱薰衣草紫指示灯常亮。深色高级建筑质感，电影宽银幕写实摄影，无文字无Logo，16:9。
- **首帧图提示词（Image Prompt · EN）**：
  > Cinematic smooth side-rear tracking shot, medium framing. Quiet minimalist dark-toned tech office corridor at 9 AM with soft directional morning window light cutting across dark slate floors. The same matte graphite-grey humanoid robot walks steadily forward carrying the black tray and hot ceramic coffee cup with flawless gyro-level stability. On its upper back, the attached compact matte-black hardware pod is clearly visible with a calm steady lavender micro-LED glow. Architectural cinematography, photorealistic, no text, no logos, 16:9.
- **图生视频提示词（Video Prompt · 中文）**：
  > 电影滑轨与机器人同速平稳侧跟拍摄。机器人步伐流畅沉稳地穿过现代暗调办公走廊朝门口方向行进，双手托举的咖啡杯稳如泰山、咖啡液面几乎静止，后背黑色小盒子的细微紫光柔和常亮。光影随行走自然流过机身金属面，极其克制高级，5秒。
- **图生视频提示词（Video Prompt · EN）**：
  > Smooth dolly tracking shot moving at the exact pace of the robot. The robot walks steadily and naturally down the minimalist dark architectural corridor toward the lobby, keeping the coffee tray dead-level with zero liquid slosh. The compact matte-black pod on its back maintains a subtle steady lavender dot as soft morning light glides across its matte graphite casing. Ultra-clean realistic motion, 5 seconds.

---

### SHOT 04 · 门口奉客（体验闭环完成）
- **目标文件路径**：`assets/04-guest-serve.mp4`
- **对应 APP 节点**：左侧第 4 张卡；点击「标记本时段完成」或服务时段结束时切换展示。
- **首帧图提示词（Image Prompt · 中文）**：
  > 现代科技公司门口极简会客区，中景。深色木质会客桌旁坐着一位衣着得体的来访商务客人（侧背影，不抢主体）。同一台哑光石墨灰人形机器人站在桌旁，双手平稳低俯，正将热气微升的陶瓷咖啡杯轻放到客人面前的深色桌面上，光线柔和克制，电影级真实商业纪实感，无文字无Logo，16:9。
- **首帧图提示词（Image Prompt · EN）**：
  > Minimalist dark-toned tech company lobby lounge, medium shot. A smartly dressed visiting guest sits calmly beside a dark walnut lounge table (seen from a subtle three-quarter back angle, keeping focus on the robot). The same matte graphite-grey humanoid robot stands gracefully beside the table, lowering the warm ceramic latte cup smoothly onto the table in front of the guest. Soft refined morning lighting, understated documentary realism, no text, no logos, 16:9.
- **图生视频提示词（Video Prompt · 中文）**：
  > 缓慢轻微环绕镜头。机器人稳稳将陶瓷咖啡杯轻放在深色木桌上，双手优雅收回并略微退后半步保持礼貌待命；来访客人微微点头微笑，自然伸手轻扶咖啡杯。画面温暖克制、真实流畅，5秒。
- **图生视频提示词（Video Prompt · EN）**：
  > Slow subtle orbital camera drift. The robot gently places the ceramic coffee cup onto the dark table, smoothly retracts its hands, and steps back half a pace into polite standby posture. The seated guest gives a subtle appreciative nod and naturally reaches toward the cup. Calm, authentic, photorealistic commercial footage, 5 seconds.

---

## 三、合成交付清单（Glot Bot 出片后直接交给我）

| 镜头 | 期望文件名 | 对应网页槽位 | 备选替换 |
| :--- | :--- | :--- | :--- |
| SHOT 01 | `assets/01-box-attach.mp4` | 贴盒接入卡 & 刷入态 | 支持先用真实照片（JPG/PNG）占位 |
| SHOT 02 | `assets/02-coffee-pickup.mp4` | 接取咖啡卡 & 训练态 | 同上 |
| SHOT 03 | `assets/03-coffee-carry.mp4` | 稳态端送卡 & **09:00 主执行弹窗** | 优先第一批生成这支！ |
| SHOT 04 | `assets/04-guest-serve.mp4` | 门口奉客卡 & 完成态 | 第二批补齐 |

> **提效建议**：如果周一前时间紧，优先让 Glot Bot 先出 **SHOT 03（稳态端送）** 和 **SHOT 01（贴盒接入）** 这两支最核心的视频，放进 `assets/` 就能瞬间撑起整套 Demo 的视觉震撼力！
