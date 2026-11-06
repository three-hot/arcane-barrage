# 成长模块契约 · F19 当前版

`../js/progression.js` 为浏览器原生 ES module，无外部请求、无 DOM、无 Three.js 依赖。全部状态操作返回深拷贝新状态，调用者必须接住返回值；不会改变传入状态。

## 真源与覆盖

`AB03-cards.json` 是原文件完整复制；`cards.js` 是相同数据的 ES module 导出。当前 78 张全部启用，暂缓 0 张，逐批证据与运行适配见 `progression-coverage.json`。辅位元素卡按后修订规则用于解锁新元素，已解锁不重复出现。角色2级首选从六系任选并立即装备，此后解锁卡不自动换装。权重直接使用 weight，不再乘 typeWeight。

剩余 24 张经过技术负责人逐批真实 Chrome 效果探针后开放；成长层负责条件、抽取、计层与派生状态，战斗层负责实际效果。原卡中的缺参、反向叠层和无限哨兵已在 `progression.js` 的 `CARD_REVISIONS`、派生逻辑与战斗命名初值中显式适配，未覆盖原始 AB03 数据。旧 4000 局卡池比例模拟不代表当前三选一实机分布；平衡和自然整局体验尚待验证。

## API

- `createProgression(mainElement)`：六系 ID 为 fire/wind/thunder/water/wood/earth。
- `eligibleCards(state)`：返回当前合法卡，不修改状态。
- `rollOffers(state,rng=Math.random)`：返回新 state，`.offers` 中最多三张唯一 ID，卡尚未选完时保持原 offers。rng 必须返回 [0,1)。前两次选择保证至少含一个辅位解锁候选。卡池全耗尽时 exhausted=true，无虚构兜底卡。
- `applyOffer(state,offerId,expectedSerial=state.offerSerial)`：当前合法候选才能选择；清空 offers 并计层。UI 应捕获 offerSerial 并以第三参传回，拒绝延迟旧点击。选卡时应暂停模拟。
- `advancePlayerLevel(state,level)`：角色2/4/6/9/12/16级保证主技能达到2/3/4/5/6/7级。首次升到角色2级需要20点击杀经验，自动到账。
- `firstSubOffers(state)`：首次升级展示六种辅位解锁卡，确认后装备并消耗本次选卡机会。
- `advanceArea(state,completedArea)`：1..5，按序且幂等，区域奖励为最低主位等级，五区完成至少 Lv6；重置切辅冷却。必须第五区区域守护者后调用，再接终局 Boss。
- `defeatFinalBoss(state)`：五区后主位到 Lv7，幂等。
- `canSwitchSub(state,element)`：`{ok,reason}`；主位 Lv1 禁止，要求已解锁、非当前元素、冷却结束。
- `switchSub(state,element)`：首装备设辅 Lv1，后续保留槽等级与技能；12 秒冷却、0.5 秒锁移，clearResidualSerial 递增供战斗清旧辅位残留。支持同系。
- `tickProgression(state,dt)`：dt 为非负秒；仅活动模拟时推进冷却。
- `deriveSpellStats(state,baseMain)`：原弹体配置上覆盖 damage/cd/speed/radius/splash/pierce/bounce/bounceFalloff/multi/homing/fusion。应用普通卡修正、空辅 +30% 和当前同系已获进化的数值效果；区域等级形态由战斗层负责。
- `effectiveCombatMods(state)`：返回当前战斗有效的 modifiers；已获进化仅在主辅同系时叠入特殊效果。进化半径/穿透/弹跳由 deriveSpellStats 处理，不在此重复叠加。
- `rollChoices/applyChoice` 为 rollOffers/applyOffer 别名，返回类型相同。

## 状态同步与战斗消费

state 含 mainElement/mainLevel/subElement/subLevel/unlockedSubs/completedAreas/finalBossDefeated/cardStacks/mods/evolutions/hp/maxHp/shield/maxShield/offers/offerSerial/choicesTaken/switchCooldown/switchLock/clearResidualSerial。

战斗每次选卡前同步实际 hp/maxHp/shield/maxShield，选卡后复制回战斗角色；最大生命加值同时回复等量生命，负值只夹生命上限，立即治疗不得超过最大生命。maxHpMul 累加百分比，不重复复利。

mods 加值默认 0，乘值默认 1；projRadius/homing/dashCd/subDuration/subInterval 为乘值。damage/fireRate/moveSpeed/critChance/critMult/burnDps/lifesteal/xpGain/subPower/subRadius/subStackMax/subLifesteal 等为加值；dashIframe 为加秒，extraShots/pierceBonus/bounceBonus 为加数量。fireRate 依卡文意指发射间隔减免，不是攻击速率加成。全部支持字段见 SUPPORTED_STATS 与覆盖报告。

残留范围只对风/木/土出卡，持续时间对火/风/雷/木/土出卡，叠层上限只对火出卡；集中只对火/风/木/土，引爆排除水，回响只对风/木/土。已获槽技能换辅位后保留，但不适用的效果在战斗层停用；辅位已到等级上限仍可抽槽技能。其他先决条件保持原卡主元素、主等级、辅位非空与升级余量。

## 运行适配与进化

燃爆蓄力、风刃回旋、雷暴、潮汐、震地、回响限选一次，避免原始计数/秒数相加导致反向成长或无意义重复。其他可叠卡按运行文案说明二层增益；cardStacks 始终保留真实次数。

加速不新增会削弱旧机制的冷却：每次主命中保留旧触发，再累计额外触发 credit，双层 ratio 为 0.7225；无命中时不自动触发。集中/回响只有顶层残留推进计数，二次触发不递归计数。引爆只自然到期触发，切辅/卸载/死亡/提前消失不爆。

进化选择只登记 `evolutions[element]=cardId` 和 cardStacks，不永久写入通用 mods；切走同系停用，切回恢复，不能再抽第二次。水按原文体积 ×1.8，半径 ×cbrt(1.8)；火灼烧、风穿透、雷弹跳的“无限”在派生运行值转换为 Infinity，序列化 state 不存 Infinity。风雷仍依目标 ID 去重，防循环回跳。切辅清理进化来源区域/弹体和时钟，并还原存量主弹的普通参数；主位普通来源保留。

## 验证

执行 `node --experimental-default-type=module prototype/data/progression.test.mjs`，22 组通过：含六系各 34 次升级、全部扩展卡的原始数值与二层/限次、辅位元素过滤、等级余量、失效候选、区域升级幂等、生命变化、进化实际选择/不可重复/临时门控/切回恢复及 JSON 状态有限性。这是成长层验证，不替代浏览器效果验证。

技术逐批真实 Chrome 探针记录在覆盖报告 F19.batches，各批显式标注 live stdout，不虚构磁盘证据路径；包含伤害、空间、触发次数、暂停、切换、重开与递归边界。此前 54/54、60/60、72/72 真实 DOM 选卡回归已报告通过；本次最终 78/78 选卡回归与主 Agent 独立验收仍以技术后续结果为准。自然正常数值整局、长期性能、移动端、真人体验及数值平衡不在本次通过范围。
