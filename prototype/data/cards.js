export const SOURCE_CARDS = [
  {
    "id": "ms_fire_01",
    "name": "余烬扩散",
    "type": "main_skill",
    "slot": "main",
    "element": "fire",
    "require": {
      "mainElement": "fire"
    },
    "desc": "溅射半径 +25%。",
    "effects": [
      {
        "stat": "splash",
        "op": "add",
        "value": 0.25
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "fire"
    ],
    "weight": 82.62,
    "typeWeight": 0.8262,
    "relWeight": 100
  },
  {
    "id": "ms_fire_02",
    "name": "灼热核心",
    "type": "main_skill",
    "slot": "main",
    "element": "fire",
    "require": {
      "mainElement": "fire"
    },
    "desc": "命中额外附加一层灼烧（无视辅位元素）。",
    "effects": [
      {
        "stat": "mainBurnOnHit",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "fire"
    ],
    "weight": 41.31,
    "typeWeight": 0.8262,
    "relWeight": 50
  },
  {
    "id": "ms_fire_03",
    "name": "火焰喷射",
    "type": "main_skill",
    "slot": "main",
    "element": "fire",
    "require": {
      "mainElement": "fire",
      "mainLevelMin": 3
    },
    "desc": "命中后在地面留下火痕，踩到的敌人持续受伤。",
    "effects": [
      {
        "stat": "fireTrailOnHit",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "fire"
    ],
    "weight": 37.18,
    "typeWeight": 0.8262,
    "relWeight": 45
  },
  {
    "id": "ms_fire_04",
    "name": "燃爆蓄力",
    "type": "main_skill",
    "slot": "main",
    "element": "fire",
    "require": {
      "mainElement": "fire",
      "mainLevelMin": 5
    },
    "desc": "每 5 次命中，下一发必定暴击且范围翻倍。",
    "effects": [
      {
        "stat": "burstEveryN",
        "op": "add",
        "value": 5
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "fire"
    ],
    "weight": 13.22,
    "typeWeight": 0.8262,
    "relWeight": 16
  },
  {
    "id": "ms_fire_05",
    "name": "爆裂连锁",
    "type": "main_skill",
    "slot": "main",
    "element": "fire",
    "require": {
      "mainElement": "fire",
      "mainLevelMin": 5
    },
    "desc": "溅射命中的敌人再向四周溅射一次（原溅射 50%）。",
    "effects": [
      {
        "stat": "splashChain",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "fire"
    ],
    "weight": 11.57,
    "typeWeight": 0.8262,
    "relWeight": 14
  },
  {
    "id": "ms_wind_01",
    "name": "锐化",
    "type": "main_skill",
    "slot": "main",
    "element": "wind",
    "require": {
      "mainElement": "wind"
    },
    "desc": "穿透 +1。",
    "effects": [
      {
        "stat": "pierceBonus",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "wind"
    ],
    "weight": 82.62,
    "typeWeight": 0.8262,
    "relWeight": 100
  },
  {
    "id": "ms_wind_02",
    "name": "疾风",
    "type": "main_skill",
    "slot": "main",
    "element": "wind",
    "require": {
      "mainElement": "wind"
    },
    "desc": "弹体飞行速度 +30%。",
    "effects": [
      {
        "stat": "projSpeed",
        "op": "add",
        "value": 0.3
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "wind"
    ],
    "weight": 78.49,
    "typeWeight": 0.8262,
    "relWeight": 95
  },
  {
    "id": "ms_wind_03",
    "name": "刃返",
    "type": "main_skill",
    "slot": "main",
    "element": "wind",
    "require": {
      "mainElement": "wind",
      "mainLevelMin": 3
    },
    "desc": "被穿透过的敌人受 15% 额外伤害（叠 2 层）。",
    "effects": [
      {
        "stat": "pierceVuln",
        "op": "add",
        "value": 0.15
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "wind"
    ],
    "weight": 37.18,
    "typeWeight": 0.8262,
    "relWeight": 45
  },
  {
    "id": "ms_wind_04",
    "name": "风刃回旋",
    "type": "main_skill",
    "slot": "main",
    "element": "wind",
    "require": {
      "mainElement": "wind",
      "mainLevelMin": 3
    },
    "desc": "弹体到达最大距离后返回，返回途中同样造成伤害。",
    "effects": [
      {
        "stat": "boomerang",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "wind"
    ],
    "weight": 14.87,
    "typeWeight": 0.8262,
    "relWeight": 18
  },
  {
    "id": "ms_wind_05",
    "name": "切割",
    "type": "main_skill",
    "slot": "main",
    "element": "wind",
    "require": {
      "mainElement": "wind",
      "mainLevelMin": 5
    },
    "desc": "对同一目标连续命中时，每次伤害递增 12%（上限 60%）。",
    "effects": [
      {
        "stat": "consecutiveBonus",
        "op": "add",
        "value": 0.12
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "wind"
    ],
    "weight": 33.05,
    "typeWeight": 0.8262,
    "relWeight": 40
  },
  {
    "id": "ms_thunder_01",
    "name": "导电",
    "type": "main_skill",
    "slot": "main",
    "element": "thunder",
    "require": {
      "mainElement": "thunder"
    },
    "desc": "弹跳次数 +1。",
    "effects": [
      {
        "stat": "bounceBonus",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "thunder"
    ],
    "weight": 82.62,
    "typeWeight": 0.8262,
    "relWeight": 100
  },
  {
    "id": "ms_thunder_02",
    "name": "高频",
    "type": "main_skill",
    "slot": "main",
    "element": "thunder",
    "require": {
      "mainElement": "thunder"
    },
    "desc": "弹跳衰减 0.82 → 0.92。",
    "effects": [
      {
        "stat": "bounceFalloff",
        "op": "add",
        "value": 0.1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "thunder"
    ],
    "weight": 39.66,
    "typeWeight": 0.8262,
    "relWeight": 48
  },
  {
    "id": "ms_thunder_03",
    "name": "雷网",
    "type": "main_skill",
    "slot": "main",
    "element": "thunder",
    "require": {
      "mainElement": "thunder",
      "mainLevelMin": 3
    },
    "desc": "弹跳路径留下 0.6 秒雷痕，经过的敌人受伤。",
    "effects": [
      {
        "stat": "bounceTrail",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "thunder"
    ],
    "weight": 13.22,
    "typeWeight": 0.8262,
    "relWeight": 16
  },
  {
    "id": "ms_thunder_04",
    "name": "静电场",
    "type": "main_skill",
    "slot": "main",
    "element": "thunder",
    "require": {
      "mainElement": "thunder",
      "mainLevelMin": 3
    },
    "desc": "命中时 25% 概率使目标麻痹 0.8 秒。",
    "effects": [
      {
        "stat": "staticChance",
        "op": "add",
        "value": 0.25
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "thunder"
    ],
    "weight": 36.35,
    "typeWeight": 0.8262,
    "relWeight": 44
  },
  {
    "id": "ms_thunder_05",
    "name": "雷暴",
    "type": "main_skill",
    "slot": "main",
    "element": "thunder",
    "require": {
      "mainElement": "thunder",
      "mainLevelMin": 5
    },
    "desc": "每 8 秒在随机敌人头顶落下一道雷。",
    "effects": [
      {
        "stat": "periodicLightning",
        "op": "add",
        "value": 8
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "thunder"
    ],
    "weight": 12.39,
    "typeWeight": 0.8262,
    "relWeight": 15
  },
  {
    "id": "ms_water_01",
    "name": "深压",
    "type": "main_skill",
    "slot": "main",
    "element": "water",
    "require": {
      "mainElement": "water"
    },
    "desc": "弹体半径 +25%。",
    "effects": [
      {
        "stat": "projRadius",
        "op": "mul",
        "value": 1.25
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "water"
    ],
    "weight": 82.62,
    "typeWeight": 0.8262,
    "relWeight": 100
  },
  {
    "id": "ms_water_02",
    "name": "潮涌",
    "type": "main_skill",
    "slot": "main",
    "element": "water",
    "require": {
      "mainElement": "water"
    },
    "desc": "命中减速 45%→60%，持续 +1 秒。",
    "effects": [
      {
        "stat": "slowPower",
        "op": "add",
        "value": 0.15
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "water"
    ],
    "weight": 39.66,
    "typeWeight": 0.8262,
    "relWeight": 48
  },
  {
    "id": "ms_water_03",
    "name": "漩涡",
    "type": "main_skill",
    "slot": "main",
    "element": "water",
    "require": {
      "mainElement": "water",
      "mainLevelMin": 3
    },
    "desc": "命中处生成半径 2m 漩涡，持续 2 秒，吸附并伤害。",
    "effects": [
      {
        "stat": "waterVortex",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "water"
    ],
    "weight": 13.22,
    "typeWeight": 0.8262,
    "relWeight": 16
  },
  {
    "id": "ms_water_04",
    "name": "水幕",
    "type": "main_skill",
    "slot": "main",
    "element": "water",
    "require": {
      "mainElement": "water",
      "mainLevelMin": 3
    },
    "desc": "命中时获得 8 点护盾。",
    "effects": [
      {
        "stat": "hitShield",
        "op": "add",
        "value": 8
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "water"
    ],
    "weight": 36.35,
    "typeWeight": 0.8262,
    "relWeight": 44
  },
  {
    "id": "ms_water_05",
    "name": "潮汐",
    "type": "main_skill",
    "slot": "main",
    "element": "water",
    "require": {
      "mainElement": "water",
      "mainLevelMin": 5
    },
    "desc": "每 6 秒向四周发射一圈水弹。",
    "effects": [
      {
        "stat": "tideEveryN",
        "op": "add",
        "value": 6
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "water"
    ],
    "weight": 12.39,
    "typeWeight": 0.8262,
    "relWeight": 15
  },
  {
    "id": "ms_wood_01",
    "name": "繁茂",
    "type": "main_skill",
    "slot": "main",
    "element": "wood",
    "require": {
      "mainElement": "wood"
    },
    "desc": "每轮发射弹数 +1。",
    "effects": [
      {
        "stat": "extraShots",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "wood"
    ],
    "weight": 82.62,
    "typeWeight": 0.8262,
    "relWeight": 100
  },
  {
    "id": "ms_wood_02",
    "name": "追猎",
    "type": "main_skill",
    "slot": "main",
    "element": "wood",
    "require": {
      "mainElement": "wood"
    },
    "desc": "追踪转向速度 +50%。",
    "effects": [
      {
        "stat": "homing",
        "op": "mul",
        "value": 1.5
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "wood"
    ],
    "weight": 78.49,
    "typeWeight": 0.8262,
    "relWeight": 95
  },
  {
    "id": "ms_wood_03",
    "name": "寄生",
    "type": "main_skill",
    "slot": "main",
    "element": "wood",
    "require": {
      "mainElement": "wood",
      "mainLevelMin": 3
    },
    "desc": "命中额外生成一处藤蔓（独立于辅位）。",
    "effects": [
      {
        "stat": "mainVineOnHit",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "wood"
    ],
    "weight": 37.18,
    "typeWeight": 0.8262,
    "relWeight": 45
  },
  {
    "id": "ms_wood_04",
    "name": "藤甲",
    "type": "main_skill",
    "slot": "main",
    "element": "wood",
    "require": {
      "mainElement": "wood",
      "mainLevelMin": 3
    },
    "desc": "受到伤害时，向攻击者反弹 30% 伤害。",
    "effects": [
      {
        "stat": "thornArmor",
        "op": "add",
        "value": 0.3
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "wood"
    ],
    "weight": 33.05,
    "typeWeight": 0.8262,
    "relWeight": 40
  },
  {
    "id": "ms_wood_05",
    "name": "生长",
    "type": "main_skill",
    "slot": "main",
    "element": "wood",
    "require": {
      "mainElement": "wood",
      "mainLevelMin": 5
    },
    "desc": "命中回复 0.8% 最大生命。",
    "effects": [
      {
        "stat": "lifesteal",
        "op": "add",
        "value": 0.008
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "wood"
    ],
    "weight": 14.87,
    "typeWeight": 0.8262,
    "relWeight": 18
  },
  {
    "id": "ms_earth_01",
    "name": "沉重",
    "type": "main_skill",
    "slot": "main",
    "element": "earth",
    "require": {
      "mainElement": "earth"
    },
    "desc": "命中爆炸半径 +30%。",
    "effects": [
      {
        "stat": "splash",
        "op": "add",
        "value": 0.3
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "earth"
    ],
    "weight": 82.62,
    "typeWeight": 0.8262,
    "relWeight": 100
  },
  {
    "id": "ms_earth_02",
    "name": "石壁",
    "type": "main_skill",
    "slot": "main",
    "element": "earth",
    "require": {
      "mainElement": "earth"
    },
    "desc": "命中处生成 1.5m 石墙，存在 4 秒，可挡弹幕。",
    "effects": [
      {
        "stat": "stoneWall",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "earth"
    ],
    "weight": 42.96,
    "typeWeight": 0.8262,
    "relWeight": 52
  },
  {
    "id": "ms_earth_03",
    "name": "地裂",
    "type": "main_skill",
    "slot": "main",
    "element": "earth",
    "require": {
      "mainElement": "earth",
      "mainLevelMin": 3
    },
    "desc": "命中处生成地刺，持续 3 秒，伤害并推挤敌人。",
    "effects": [
      {
        "stat": "earthSpike",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "earth"
    ],
    "weight": 13.22,
    "typeWeight": 0.8262,
    "relWeight": 16
  },
  {
    "id": "ms_earth_04",
    "name": "岩石护甲",
    "type": "main_skill",
    "slot": "main",
    "element": "earth",
    "require": {
      "mainElement": "earth",
      "mainLevelMin": 3
    },
    "desc": "最大生命 +18%。",
    "effects": [
      {
        "stat": "maxHpMul",
        "op": "add",
        "value": 0.18
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "earth"
    ],
    "weight": 37.18,
    "typeWeight": 0.8262,
    "relWeight": 45
  },
  {
    "id": "ms_earth_05",
    "name": "震地",
    "type": "main_skill",
    "slot": "main",
    "element": "earth",
    "require": {
      "mainElement": "earth",
      "mainLevelMin": 5
    },
    "desc": "每 10 秒震地，范围内敌人眩晕 1.2 秒。",
    "effects": [
      {
        "stat": "quakeEveryN",
        "op": "add",
        "value": 10
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "earth"
    ],
    "weight": 12.39,
    "typeWeight": 0.8262,
    "relWeight": 15
  },
  {
    "id": "se_fire",
    "name": "辅位 · 火",
    "type": "sub_element",
    "slot": "sub",
    "element": "fire",
    "require": {},
    "desc": "抽到后立即将辅位元素替换为【火】（等级与槽位技能保留）。残留效果：命中后附加灼烧，持续掉血可叠层。",
    "effects": [
      {
        "stat": "sub_element",
        "op": "set",
        "value": "fire"
      },
      {
        "stat": "sub_switch_now",
        "op": "set",
        "value": true
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [
      "sub",
      "fire"
    ],
    "weight": 4.84,
    "typeWeight": 0.0484,
    "relWeight": 100
  },
  {
    "id": "se_wind",
    "name": "辅位 · 风",
    "type": "sub_element",
    "slot": "sub",
    "element": "wind",
    "require": {},
    "desc": "抽到后立即将辅位元素替换为【风】（等级与槽位技能保留）。残留效果：命中后向四周分裂出小子弹。",
    "effects": [
      {
        "stat": "sub_element",
        "op": "set",
        "value": "wind"
      },
      {
        "stat": "sub_switch_now",
        "op": "set",
        "value": true
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [
      "sub",
      "wind"
    ],
    "weight": 4.84,
    "typeWeight": 0.0484,
    "relWeight": 100
  },
  {
    "id": "se_thunder",
    "name": "辅位 · 雷",
    "type": "sub_element",
    "slot": "sub",
    "element": "thunder",
    "require": {},
    "desc": "抽到后立即将辅位元素替换为【雷】（等级与槽位技能保留）。残留效果：命中后短暂停止敌人移动，可打断蓄力。",
    "effects": [
      {
        "stat": "sub_element",
        "op": "set",
        "value": "thunder"
      },
      {
        "stat": "sub_switch_now",
        "op": "set",
        "value": true
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [
      "sub",
      "thunder"
    ],
    "weight": 4.84,
    "typeWeight": 0.0484,
    "relWeight": 100
  },
  {
    "id": "se_water",
    "name": "辅位 · 水",
    "type": "sub_element",
    "slot": "sub",
    "element": "water",
    "require": {},
    "desc": "抽到后立即将辅位元素替换为【水】（等级与槽位技能保留）。残留效果：命中回复护盾，护盾先于生命承伤。",
    "effects": [
      {
        "stat": "sub_element",
        "op": "set",
        "value": "water"
      },
      {
        "stat": "sub_switch_now",
        "op": "set",
        "value": true
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [
      "sub",
      "water"
    ],
    "weight": 4.84,
    "typeWeight": 0.0484,
    "relWeight": 100
  },
  {
    "id": "se_wood",
    "name": "辅位 · 木",
    "type": "sub_element",
    "slot": "sub",
    "element": "wood",
    "require": {},
    "desc": "抽到后立即将辅位元素替换为【木】（等级与槽位技能保留）。残留效果：命中处生成藤蔓，持续伤害并减速。",
    "effects": [
      {
        "stat": "sub_element",
        "op": "set",
        "value": "wood"
      },
      {
        "stat": "sub_switch_now",
        "op": "set",
        "value": true
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [
      "sub",
      "wood"
    ],
    "weight": 4.84,
    "typeWeight": 0.0484,
    "relWeight": 100
  },
  {
    "id": "se_earth",
    "name": "辅位 · 土",
    "type": "sub_element",
    "slot": "sub",
    "element": "earth",
    "require": {},
    "desc": "抽到后立即将辅位元素替换为【土】（等级与槽位技能保留）。残留效果：命中处地面凸起尖刺，阻挡并伤害。",
    "effects": [
      {
        "stat": "sub_element",
        "op": "set",
        "value": "earth"
      },
      {
        "stat": "sub_switch_now",
        "op": "set",
        "value": true
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [
      "sub",
      "earth"
    ],
    "weight": 4.84,
    "typeWeight": 0.0484,
    "relWeight": 100
  },
  {
    "id": "sl_01",
    "name": "辅位共鸣",
    "type": "sub_level",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "辅位等级 +1。等级属于槽位，换元素不丢。",
    "effects": [
      {
        "stat": "sub_level",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [],
    "weight": 46.28,
    "typeWeight": 0.4628,
    "relWeight": 100
  },
  {
    "id": "sl_02",
    "name": "辅位精进",
    "type": "sub_level",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "辅位等级 +1，辅位残留强度 +12%。",
    "effects": [
      {
        "stat": "sub_level",
        "op": "add",
        "value": 1
      },
      {
        "stat": "subPower",
        "op": "add",
        "value": 0.12
      }
    ],
    "rarity": "rare",
    "maxStack": 99,
    "tags": [],
    "weight": 22.22,
    "typeWeight": 0.4628,
    "relWeight": 48
  },
  {
    "id": "sl_03",
    "name": "辅位狂潮",
    "type": "sub_level",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any",
      "subLevelHeadroom": 2
    },
    "desc": "辅位等级 +2。仅当辅位距上限至少差 2 级时出现。",
    "effects": [
      {
        "stat": "sub_level",
        "op": "add",
        "value": 2
      }
    ],
    "rarity": "legend",
    "maxStack": 99,
    "tags": [],
    "weight": 6.48,
    "typeWeight": 0.4628,
    "relWeight": 14
  },
  {
    "id": "sl_04",
    "name": "辅位淬炼",
    "type": "sub_level",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "辅位等级 +1，辅位槽技能效果 +10%。",
    "effects": [
      {
        "stat": "sub_level",
        "op": "add",
        "value": 1
      },
      {
        "stat": "slotSkillPower",
        "op": "add",
        "value": 0.1
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [],
    "weight": 41.66,
    "typeWeight": 0.4628,
    "relWeight": 90
  },
  {
    "id": "sl_05",
    "name": "辅位扩张",
    "type": "sub_level",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "辅位等级 +1，辅位残留作用范围 +15%。",
    "effects": [
      {
        "stat": "sub_level",
        "op": "add",
        "value": 1
      },
      {
        "stat": "subRadius",
        "op": "add",
        "value": 0.15
      }
    ],
    "rarity": "rare",
    "maxStack": 99,
    "tags": [],
    "weight": 20.36,
    "typeWeight": 0.4628,
    "relWeight": 44
  },
  {
    "id": "sl_06",
    "name": "辅位专注",
    "type": "sub_level",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "辅位等级 +1，共鸣获取 +10%。",
    "effects": [
      {
        "stat": "sub_level",
        "op": "add",
        "value": 1
      },
      {
        "stat": "resonanceGain",
        "op": "add",
        "value": 0.1
      }
    ],
    "rarity": "common",
    "maxStack": 99,
    "tags": [],
    "weight": 37.03,
    "typeWeight": 0.4628,
    "relWeight": 80
  },
  {
    "id": "ss_01",
    "name": "爆裂残留",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留触发时追加一次小范围爆炸。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subExplode",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 36.38,
    "typeWeight": 0.3638,
    "relWeight": 100
  },
  {
    "id": "ss_02",
    "name": "扩散",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留作用范围 +30%。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subRadius",
        "op": "add",
        "value": 0.3
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 36.38,
    "typeWeight": 0.3638,
    "relWeight": 100
  },
  {
    "id": "ss_03",
    "name": "传递",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留可传递到额外 +1 个目标。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subTargets",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 18.92,
    "typeWeight": 0.3638,
    "relWeight": 52
  },
  {
    "id": "ss_04",
    "name": "汲取",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留生效时回复 1% 最大生命。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subLifesteal",
        "op": "add",
        "value": 0.01
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 16.74,
    "typeWeight": 0.3638,
    "relWeight": 46
  },
  {
    "id": "ss_05",
    "name": "加速",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留触发间隔 −15%。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subInterval",
        "op": "mul",
        "value": 0.85
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 33.47,
    "typeWeight": 0.3638,
    "relWeight": 92
  },
  {
    "id": "ss_06",
    "name": "持久",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留持续时间 +25%。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subDuration",
        "op": "mul",
        "value": 1.25
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 34.93,
    "typeWeight": 0.3638,
    "relWeight": 96
  },
  {
    "id": "ss_07",
    "name": "叠层",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留可叠层数 +2。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subStackMax",
        "op": "add",
        "value": 2
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 17.46,
    "typeWeight": 0.3638,
    "relWeight": 48
  },
  {
    "id": "ss_08",
    "name": "连锁",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留有 20% 概率立刻再触发一次。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subRepeatChance",
        "op": "add",
        "value": 0.2
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 5.82,
    "typeWeight": 0.3638,
    "relWeight": 16
  },
  {
    "id": "ss_09",
    "name": "集中",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留对同一目标连续触发时伤害 +20%。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subFocus",
        "op": "add",
        "value": 0.2
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 16.01,
    "typeWeight": 0.3638,
    "relWeight": 44
  },
  {
    "id": "ss_10",
    "name": "引爆",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留结束时产生一次范围爆发。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subDetonate",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 15.28,
    "typeWeight": 0.3638,
    "relWeight": 42
  },
  {
    "id": "ss_11",
    "name": "回响",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "每触发 5 次残留，下一次范围与伤害翻倍。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subEcho",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 5.09,
    "typeWeight": 0.3638,
    "relWeight": 14
  },
  {
    "id": "ss_12",
    "name": "共鸣",
    "type": "sub_skill",
    "slot": "sub",
    "element": null,
    "require": {
      "subElement": "any"
    },
    "desc": "残留伤害 +15%。（效果随当前辅位元素改写）",
    "effects": [
      {
        "stat": "subPower",
        "op": "add",
        "value": 0.15
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "skill",
      "slot"
    ],
    "weight": 36.38,
    "typeWeight": 0.3638,
    "relWeight": 100
  },
  {
    "id": "g_01",
    "name": "元素共鸣",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "所有伤害 +12%。",
    "effects": [
      {
        "stat": "damage",
        "op": "add",
        "value": 0.12
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 7.16,
    "typeWeight": 0.0716,
    "relWeight": 100
  },
  {
    "id": "g_02",
    "name": "急速咏唱",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "自动开火间隔 −14%。",
    "effects": [
      {
        "stat": "fireRate",
        "op": "add",
        "value": 0.14
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 7.16,
    "typeWeight": 0.0716,
    "relWeight": 100
  },
  {
    "id": "g_03",
    "name": "轻身术",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "移动速度 +10%。",
    "effects": [
      {
        "stat": "moveSpeed",
        "op": "add",
        "value": 0.1
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 6.8,
    "typeWeight": 0.0716,
    "relWeight": 95
  },
  {
    "id": "g_04",
    "name": "致命精准",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "暴击率 +8%。",
    "effects": [
      {
        "stat": "critChance",
        "op": "add",
        "value": 0.08
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 6.44,
    "typeWeight": 0.0716,
    "relWeight": 90
  },
  {
    "id": "g_05",
    "name": "毁灭之瞳",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "暴击伤害 +35%。",
    "effects": [
      {
        "stat": "critMult",
        "op": "add",
        "value": 0.35
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 3.72,
    "typeWeight": 0.0716,
    "relWeight": 52
  },
  {
    "id": "g_06",
    "name": "生命结晶",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "最大生命 +25，并回复 25。",
    "effects": [
      {
        "stat": "maxHp",
        "op": "add",
        "value": 25
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 6.44,
    "typeWeight": 0.0716,
    "relWeight": 90
  },
  {
    "id": "g_07",
    "name": "护盾符文",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "护盾上限 +20。",
    "effects": [
      {
        "stat": "shieldMax",
        "op": "add",
        "value": 20
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 5.87,
    "typeWeight": 0.0716,
    "relWeight": 82
  },
  {
    "id": "g_08",
    "name": "疾影步",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "闪避冷却 −22%。",
    "effects": [
      {
        "stat": "dashCd",
        "op": "mul",
        "value": 0.78
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 5.87,
    "typeWeight": 0.0716,
    "relWeight": 82
  },
  {
    "id": "g_09",
    "name": "扩散增幅",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "所有溅射范围 +30%。",
    "effects": [
      {
        "stat": "splash",
        "op": "add",
        "value": 0.3
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 5.58,
    "typeWeight": 0.0716,
    "relWeight": 78
  },
  {
    "id": "g_10",
    "name": "穿甲附魔",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "所有弹体穿透 +1。",
    "effects": [
      {
        "stat": "pierceBonus",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 3.44,
    "typeWeight": 0.0716,
    "relWeight": 48
  },
  {
    "id": "g_13",
    "name": "燃烧催化",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "灼烧类持续伤害 +40%。",
    "effects": [
      {
        "stat": "burnDps",
        "op": "add",
        "value": 0.4
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 4.87,
    "typeWeight": 0.0716,
    "relWeight": 68
  },
  {
    "id": "g_15",
    "name": "元素汲取",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "命中回复 1.2% 最大生命。",
    "effects": [
      {
        "stat": "lifesteal",
        "op": "add",
        "value": 0.012
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 2.86,
    "typeWeight": 0.0716,
    "relWeight": 40
  },
  {
    "id": "g_16",
    "name": "智慧之核",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "经验获取 +30%。",
    "effects": [
      {
        "stat": "xpGain",
        "op": "add",
        "value": 0.3
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 5.15,
    "typeWeight": 0.0716,
    "relWeight": 72
  },
  {
    "id": "g_17",
    "name": "元素治愈",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "立即回复 45% 最大生命。",
    "effects": [
      {
        "stat": "healNow",
        "op": "set",
        "value": 0.45
      }
    ],
    "rarity": "common",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 4.44,
    "typeWeight": 0.0716,
    "relWeight": 62
  },
  {
    "id": "g_18",
    "name": "奥术狂怒",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "伤害 +28%，最大生命 −10。",
    "effects": [
      {
        "stat": "damage",
        "op": "add",
        "value": 0.28
      },
      {
        "stat": "maxHp",
        "op": "add",
        "value": -10
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 2.72,
    "typeWeight": 0.0716,
    "relWeight": 38
  },
  {
    "id": "g_20",
    "name": "分裂咏唱",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "每轮发射 +1 弹，单发伤害 −15%。",
    "effects": [
      {
        "stat": "extraShots",
        "op": "add",
        "value": 1
      },
      {
        "stat": "damage",
        "op": "add",
        "value": -0.15
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 2.58,
    "typeWeight": 0.0716,
    "relWeight": 36
  },
  {
    "id": "g_22",
    "name": "精准闪避",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "闪避无敌帧 +0.12 秒。",
    "effects": [
      {
        "stat": "dashIframe",
        "op": "add",
        "value": 0.12
      }
    ],
    "rarity": "rare",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 3.15,
    "typeWeight": 0.0716,
    "relWeight": 44
  },
  {
    "id": "g_24",
    "name": "超载核心",
    "type": "general",
    "slot": null,
    "element": null,
    "require": {},
    "desc": "共鸣 3 阶持续时间 +5 秒。",
    "effects": [
      {
        "stat": "overloadDur",
        "op": "add",
        "value": 5
      }
    ],
    "rarity": "legend",
    "maxStack": 2,
    "tags": [
      "general"
    ],
    "weight": 1.0,
    "typeWeight": 0.0716,
    "relWeight": 14
  },
  {
    "id": "ev_fire",
    "name": "焚天流火",
    "type": "evolve",
    "slot": "both",
    "element": "fire",
    "require": {
      "mainElement": "fire",
      "subElement": "fire"
    },
    "desc": "灼烧无上限；每 3 秒向四周喷发一次火焰。",
    "effects": [
      {
        "stat": "burnMaxStacks",
        "op": "set",
        "value": 99
      },
      {
        "stat": "fireSeaOnInterval",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 1,
    "tags": [
      "evolve",
      "fusion",
      "fire"
    ],
    "weight": 0.5,
    "typeWeight": 0.02,
    "relWeight": 25
  },
  {
    "id": "ev_wind",
    "name": "千刃风暴",
    "type": "evolve",
    "slot": "both",
    "element": "wind",
    "require": {
      "mainElement": "wind",
      "subElement": "wind"
    },
    "desc": "穿透无限；每 2.5 秒喷发一圈风刃。",
    "effects": [
      {
        "stat": "pierceBonus",
        "op": "add",
        "value": 99
      },
      {
        "stat": "windRingOnInterval",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 1,
    "tags": [
      "evolve",
      "fusion",
      "wind"
    ],
    "weight": 0.5,
    "typeWeight": 0.02,
    "relWeight": 25
  },
  {
    "id": "ev_thunder",
    "name": "万雷天牢",
    "type": "evolve",
    "slot": "both",
    "element": "thunder",
    "require": {
      "mainElement": "thunder",
      "subElement": "thunder"
    },
    "desc": "弹跳无上限；每次弹跳落雷。",
    "effects": [
      {
        "stat": "bounceBonus",
        "op": "add",
        "value": 99
      },
      {
        "stat": "bounceLightning",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 1,
    "tags": [
      "evolve",
      "fusion",
      "thunder"
    ],
    "weight": 0.5,
    "typeWeight": 0.02,
    "relWeight": 25
  },
  {
    "id": "ev_water",
    "name": "深渊之怒",
    "type": "evolve",
    "slot": "both",
    "element": "water",
    "require": {
      "mainElement": "water",
      "subElement": "water"
    },
    "desc": "重弹变巨型水球（体积 ×1.8）；命中留 3 秒深水区。",
    "effects": [
      {
        "stat": "projRadius",
        "op": "mul",
        "value": 1.8
      },
      {
        "stat": "deepWaterOnHit",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 1,
    "tags": [
      "evolve",
      "fusion",
      "water"
    ],
    "weight": 0.5,
    "typeWeight": 0.02,
    "relWeight": 25
  },
  {
    "id": "ev_wood",
    "name": "森罗万象",
    "type": "evolve",
    "slot": "both",
    "element": "wood",
    "require": {
      "mainElement": "wood",
      "subElement": "wood"
    },
    "desc": "藤蔓自动生长；每 4 秒随机敌人脚下生藤蔓。",
    "effects": [
      {
        "stat": "vineAutoGrow",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 1,
    "tags": [
      "evolve",
      "fusion",
      "wood"
    ],
    "weight": 0.5,
    "typeWeight": 0.02,
    "relWeight": 25
  },
  {
    "id": "ev_earth",
    "name": "大地之怒",
    "type": "evolve",
    "slot": "both",
    "element": "earth",
    "require": {
      "mainElement": "earth",
      "subElement": "earth"
    },
    "desc": "每 6 秒在脚下隆起一圈地刺，持续 8 秒。",
    "effects": [
      {
        "stat": "earthRingOnInterval",
        "op": "add",
        "value": 1
      }
    ],
    "rarity": "legend",
    "maxStack": 1,
    "tags": [
      "evolve",
      "fusion",
      "earth"
    ],
    "weight": 0.5,
    "typeWeight": 0.02,
    "relWeight": 25
  }
];