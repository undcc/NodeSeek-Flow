// Exact mappings retain opaque destinations; never guess other codes.
export const AFFILIATE_RULESET_VERSION = "2026-12-17.1";
export const AFFILIATE_RULES = [
  {
    "id": "aff-001",
    "merchant": "AkileCloud（AK）",
    "host": "akile.ai",
    "path": "/shop/server",
    "action": "query",
    "keys": [
      "aff_code"
    ]
  },
  {
    "id": "aff-002",
    "merchant": "Bandwagon（搬瓦工）",
    "host": "bwh81.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-003",
    "merchant": "100TB",
    "host": "100tb.io",
    "path": "/dashboard/order",
    "action": "query",
    "keys": [
      "ref"
    ]
  },
  {
    "id": "aff-004",
    "merchant": "DataOnline",
    "host": "my.dataonline.vn",
    "path": "/",
    "action": "query",
    "keys": [
      "affid"
    ]
  },
  {
    "id": "aff-005",
    "merchant": "AaITR",
    "host": "www.aaitr.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-006",
    "merchant": "DMIT（大妈）",
    "host": "www.dmit.io",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-007",
    "merchant": "Flawless Node",
    "host": "panel.flawlessnode.com",
    "action": "explicit-target",
    "pattern": "^/ref/[^/]+$"
  },
  {
    "id": "aff-008",
    "merchant": "quicksrv",
    "host": "panel.quicksrv.io",
    "action": "query",
    "keys": [
      "ref"
    ],
    "prefix": "/order/"
  },
  {
    "id": "aff-009",
    "merchant": "Lightlayer",
    "host": "account.lightlayer.net",
    "path": "/",
    "action": "query",
    "keys": [
      "affid"
    ]
  },
  {
    "id": "aff-010",
    "merchant": "HostDare",
    "host": "bill.hostdare.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-011",
    "merchant": "RackNerd（RN）",
    "host": "my.racknerd.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-012",
    "merchant": "VMISS",
    "host": "app.vmiss.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-013",
    "merchant": "Tarekcloud",
    "host": "www.tarekcloud.com",
    "action": "query",
    "keys": [
      "ref"
    ],
    "prefix": "/products/"
  },
  {
    "id": "aff-014",
    "merchant": "V.PS（小秘书）",
    "host": "vps.hosting",
    "path": "/",
    "action": "query",
    "keys": [
      "affid"
    ]
  },
  {
    "id": "aff-015",
    "merchant": "AkkoCloud",
    "host": "www.akkocloud.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-016",
    "merchant": "BageVM",
    "host": "www.bagevm.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-017",
    "merchant": "BestVM（富婆）",
    "host": "bestvm.cloud",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-018",
    "merchant": "Back Waves",
    "host": "backwaves.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-019",
    "merchant": "BUG NET",
    "host": "bug.pw",
    "action": "query",
    "keys": [
      "ref"
    ],
    "prefix": "/products/"
  },
  {
    "id": "aff-020",
    "merchant": "BlackHOST",
    "host": "black.host",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-021",
    "merchant": "ByteVirt",
    "host": "bytevirt.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-022",
    "merchant": "Churros",
    "host": "churros.cloud",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-023",
    "merchant": "Ciallo Networks",
    "host": "ciallonet.works",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-024",
    "merchant": "ColoCrossing（CCS）",
    "host": "cloud.colocrossing.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-025",
    "merchant": "CubeCloud（魔方云）",
    "host": "www.cubecloud.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-026",
    "merchant": "CstoneCloud",
    "host": "www.cstonecloud.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-027",
    "merchant": "Dotdot Networks",
    "host": "www.dotdotnetworks.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-028",
    "merchant": "DesiVPS",
    "host": "clients.desivps.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-029",
    "merchant": "EUGamehost",
    "host": "www.eugamehost.com",
    "path": "/clients/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/clients/cart.php"
  },
  {
    "id": "aff-030",
    "merchant": "DigitalVirt",
    "host": "digitalvirt.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-031",
    "merchant": "FiberState（FS）",
    "host": "billing.fiberstate.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-032",
    "merchant": "Ethernet Servers",
    "host": "www.ethernetservers.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-033",
    "merchant": "GoMami（狗妈）",
    "host": "gomami.io",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-034",
    "merchant": "GreenCloud（绿云）",
    "host": "greencloudvps.com",
    "path": "/billing/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/billing/cart.php"
  },
  {
    "id": "aff-035",
    "merchant": "Haruka",
    "host": "billing.haruka.cloud",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-036",
    "merchant": "Fast Line（台灣速連）",
    "host": "portal.fast-line.tw",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-037",
    "merchant": "HighEndNetwork",
    "host": "billing.highendnetwork.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-038",
    "merchant": "HaloCloud",
    "host": "my.halocloud.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-039",
    "merchant": "LegendVPS",
    "host": "legendvps.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-040",
    "merchant": "Lisahost（丽萨主机）",
    "host": "lisahost.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-041",
    "merchant": "JUSTG",
    "host": "www.justg.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-042",
    "merchant": "MoeCloud",
    "host": "lite.moe",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-043",
    "merchant": "Md5Host",
    "host": "www.md5host.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-044",
    "merchant": "MOACK（蘑菇）",
    "host": "www.moack.co.kr",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-045",
    "merchant": "PanstarCloud（小妈云）",
    "host": "panstar.ai",
    "path": "/servers",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-046",
    "merchant": "PPFlight",
    "host": "www.ppflight.com",
    "path": "/",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-047",
    "merchant": "PittQiao（PQS）",
    "host": "www.pqs.pw",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-048",
    "merchant": "NovixLink 诺联主机",
    "host": "novixlink.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-049",
    "merchant": "QDE",
    "host": "portal.qde.com",
    "path": "/",
    "action": "query",
    "keys": [
      "affid"
    ]
  },
  {
    "id": "aff-050",
    "merchant": "RFCHost（花卷）",
    "host": "my.rfchost.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-051",
    "merchant": "OrangeVPS",
    "host": "portal.orangevps.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-052",
    "merchant": "Rabisu",
    "host": "www.rabisu.com",
    "path": "/panel/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/panel/cart.php"
  },
  {
    "id": "aff-053",
    "merchant": "SaltyFish（咸鱼）",
    "host": "portal.saltyfish.io",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-054",
    "merchant": "RakSmart",
    "host": "billing.raksmart.com",
    "path": "/whmcs/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/whmcs/cart.php"
  },
  {
    "id": "aff-055",
    "merchant": "Sakura（樱络云）",
    "host": "portal.sakuraclouds.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-056",
    "merchant": "Spartan（斯巴达）",
    "host": "billing.spartanhost.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-057",
    "merchant": "SpeedOnline",
    "host": "idc.speedonline.cloud",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-058",
    "merchant": "SixtyNet",
    "host": "sixtynet.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-059",
    "merchant": "Skywolf",
    "host": "hk.skywolf.cloud",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-060",
    "merchant": "TNAHosting",
    "host": "tnahosting.net",
    "path": "/billing/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/billing/cart.php"
  },
  {
    "id": "aff-061",
    "merchant": "Terabix",
    "host": "clients.terabix.net",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-062",
    "merchant": "StarryDNS（星光网络）",
    "host": "my.starrydns.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-063",
    "merchant": "Tokyonline",
    "host": "www.tokyonline.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-064",
    "merchant": "VmShell",
    "host": "vmshell.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-065",
    "merchant": "wap.ac",
    "host": "wap.ac",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-066",
    "merchant": "VollCloud",
    "host": "vollcloud.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-067",
    "merchant": "YT.NET（云途）",
    "host": "cloud.yt.net",
    "action": "query",
    "keys": [
      "ref"
    ],
    "pattern": "^/server/config/[0-9]+$"
  },
  {
    "id": "aff-068",
    "merchant": "TOTHOST",
    "host": "billing.tothost.vn",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-069",
    "merchant": "ZgoCloud",
    "host": "clients.zgovps.com",
    "path": "/",
    "action": "query",
    "keys": [
      "affid"
    ]
  },
  {
    "id": "aff-070",
    "merchant": "WePC（车库云）",
    "host": "wepc.au",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-071",
    "merchant": "六六云",
    "host": "www.666clouds.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-072",
    "merchant": "数掘科技",
    "host": "www.gfvps.cn",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-073",
    "merchant": "七九网络",
    "host": "079idc.net",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-074",
    "merchant": "莱卡云",
    "host": "www.lcayun.com",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-075",
    "merchant": "华瑞云",
    "host": "huaruidc.com",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-076",
    "merchant": "ZoroCloud（索隆云）",
    "host": "my.zorocloud.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-077",
    "merchant": "热陈互联IDC RCCloud",
    "host": "rcvps.cn",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-078",
    "merchant": "领创云",
    "host": "www.lcyidc.com",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-079",
    "merchant": "吉云",
    "host": "goodlyclouds.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-080",
    "merchant": "伤心的云（Sad Cloud）",
    "host": "sadidc.com",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-081",
    "merchant": "Geelinx",
    "host": "www.geelinx.com",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-082",
    "merchant": "极络云",
    "host": "www.jiluoyun.com",
    "path": "/whmcs/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/whmcs/cart.php"
  },
  {
    "id": "aff-083",
    "merchant": "云悠（YUNYOO）",
    "host": "yunyoo.cc",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-084",
    "merchant": "野草云",
    "host": "my.yecaoyun.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-085",
    "merchant": "快快網絡",
    "host": "www.kkidc.cc",
    "path": "/cart",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-086",
    "merchant": "蔭雲（YINNET）",
    "host": "www.yin-net.com",
    "path": "/aff.php",
    "action": "whmcs",
    "keys": [
      "aff",
      "aff_rtype"
    ],
    "toPath": "/cart.php"
  },
  {
    "id": "aff-087",
    "merchant": "CloudCone（CC）",
    "host": "app.cloudcone.com",
    "path": "/",
    "action": "query",
    "keys": [
      "ref"
    ]
  },
  {
    "id": "aff-088",
    "merchant": "CloudLeadInno",
    "host": "www.cloudleadinno.com",
    "path": "/recommend/M7JbGkm0dSYL0egWz3VA",
    "action": "exact",
    "input": "https://www.cloudleadinno.com/recommend/M7JbGkm0dSYL0egWz3VA?recommend_client_id=2329",
    "output": "https://www.cloudleadinno.com/cart/goods.htm?id=6"
  },
  {
    "id": "aff-089",
    "merchant": "DogYun（狗云）",
    "host": "www.dogyun.com",
    "path": "/",
    "action": "query",
    "keys": [
      "ref"
    ]
  },
  {
    "id": "aff-090",
    "merchant": "Evoxt（益沃斯）",
    "host": "console.evoxt.com",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-091",
    "merchant": "iPRaft",
    "host": "ipraft.com",
    "path": "/",
    "action": "exact",
    "input": "https://ipraft.com/?i424660",
    "output": "https://ipraft.com/server/purchase"
  },
  {
    "id": "aff-092",
    "merchant": "is*hosting",
    "host": "ishosting.com",
    "path": "/affiliate/MzI5OCM2",
    "action": "exact",
    "input": "https://ishosting.com/affiliate/MzI5OCM2",
    "output": "https://ishosting.com/en"
  },
  {
    "id": "aff-093",
    "merchant": "ISIF Cloud",
    "host": "cloud.isif.net",
    "path": "/login",
    "action": "query",
    "keys": [
      "affiliation_code"
    ]
  },
  {
    "id": "aff-094",
    "merchant": "isvoro",
    "host": "isvoro.com",
    "path": "/",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-095",
    "merchant": "JoySolData 悦阳数据",
    "host": "www.joysol.net",
    "path": "/product.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-096",
    "merchant": "KFCHost",
    "host": "kfchost.com",
    "path": "/center/dashboard",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-097",
    "merchant": "KFCloud",
    "host": "kfcloud.net",
    "path": "/login",
    "action": "query",
    "keys": [
      "referral_code"
    ]
  },
  {
    "id": "aff-098",
    "merchant": "Neburst Networks（奶爸）",
    "host": "neburst.com",
    "path": "/register",
    "action": "query",
    "keys": [
      "aff"
    ],
    "toPath": "/auth/sign-up/"
  },
  {
    "id": "aff-099",
    "merchant": "Nube Cloud",
    "host": "nube.sh",
    "path": "/invite/213594036NETII",
    "action": "exact",
    "input": "https://nube.sh/invite/213594036NETII",
    "output": "https://nube.sh/"
  },
  {
    "id": "aff-100",
    "merchant": "Onidel Cloud",
    "host": "onidel.com",
    "path": "/",
    "action": "query",
    "keys": [
      "referral"
    ]
  },
  {
    "id": "aff-101",
    "merchant": "QQG",
    "host": "www.qqg.net",
    "path": "/recommend/OA6eoMgjqOGiW5rXn3m0",
    "action": "exact",
    "input": "https://www.qqg.net/recommend/OA6eoMgjqOGiW5rXn3m0?recommend_client_id=1012",
    "output": "https://www.qqg.net/cart/goods.htm?id=60"
  },
  {
    "id": "aff-102",
    "merchant": "Skyline Connect",
    "host": "www.skylineconnect.io",
    "path": "/signup",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-103",
    "merchant": "SkyStroll",
    "host": "skystroll.net",
    "action": "path",
    "pattern": "^/ref/[^/]+$",
    "toPath": "/store",
    "noQuery": true
  },
  {
    "id": "aff-104",
    "merchant": "V5 Server",
    "host": "account.v5.net",
    "path": "/recommend/qj1Rvlp7sINMMkatOTwF",
    "action": "exact",
    "input": "https://account.v5.net/recommend/qj1Rvlp7sINMMkatOTwF?recommend_client_id=1704",
    "output": "https://account.v5.net/cart/goods.htm?id=159"
  },
  {
    "id": "aff-105",
    "merchant": "VIP Cloud",
    "host": "www.vipserver.cloud",
    "path": "/recommend/8PYNNSQVn0nClSXvR0nS",
    "action": "exact",
    "input": "https://www.vipserver.cloud/recommend/8PYNNSQVn0nClSXvR0nS",
    "output": "https://www.vipserver.cloud/"
  },
  {
    "id": "aff-106",
    "merchant": "VMRack",
    "host": "www.vmrack.net",
    "path": "/zh-CN/activity/2026-spring",
    "action": "query",
    "keys": [
      "ref_code"
    ]
  },
  {
    "id": "aff-107",
    "merchant": "Zenlayer Cloud",
    "host": "console.zenlayer.com",
    "path": "/zec/virtualMachine/create",
    "action": "query",
    "keys": [
      "partner",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_content",
      "utm_source_secondary",
      "utm_medium_secondary",
      "utm_campaign_secondary",
      "utm_content_secondary"
    ],
    "requires": [
      "partner"
    ]
  },
  {
    "id": "aff-108",
    "merchant": "阿里云",
    "host": "www.aliyun.com",
    "path": "/product/swas",
    "action": "query",
    "keys": [
      "userCode"
    ]
  },
  {
    "id": "aff-109",
    "merchant": "华纳云",
    "host": "u.hncloud.com",
    "path": "/user/",
    "action": "hash-query",
    "keys": [
      "k",
      "K"
    ],
    "hashPath": "/purchase/activity"
  },
  {
    "id": "aff-110",
    "merchant": "跨境VPS",
    "host": "www.kjvps.com",
    "path": "/aff/PJHXMZWE",
    "action": "exact",
    "input": "https://www.kjvps.com/aff/PJHXMZWE",
    "output": "https://www.kjvps.com"
  },
  {
    "id": "aff-111",
    "merchant": "浪浪云",
    "host": "langlangy.cn",
    "path": "/",
    "action": "query",
    "keys": [
      "idigvps"
    ]
  },
  {
    "id": "aff-112",
    "merchant": "速维云",
    "host": "www.svyun.com",
    "path": "/recommend/hbKY6mB14KI9j5UpPQCq",
    "action": "exact",
    "input": "https://www.svyun.com/recommend/hbKY6mB14KI9j5UpPQCq?recommend_client_id=7251",
    "output": "https://www.svyun.com/cart/goods.htm?id=717"
  },
  {
    "id": "aff-113",
    "merchant": "腾讯云（Tencent Cloud）",
    "host": "cloud.tencent.com",
    "path": "/act/cps/redirect",
    "action": "query",
    "keys": [
      "cps_key"
    ]
  },
  {
    "id": "aff-114",
    "merchant": "干杯 Cloud",
    "host": "usvps24.com",
    "path": "/r/X0XF7WYQ",
    "action": "exact",
    "input": "https://usvps24.com/r/X0XF7WYQ",
    "output": "https://usvps24.com/register"
  },
  {
    "id": "aff-115",
    "merchant": "朝暮数据",
    "host": "www.zhaomu.com",
    "path": "/partner/18234",
    "action": "exact",
    "input": "https://www.zhaomu.com/partner/18234",
    "output": "https://www.zhaomu.com/site/index"
  },
  {
    "id": "aff-116",
    "merchant": "慈云数据",
    "host": "www.ciyundata.com",
    "path": "/recommend/ojJqDR41SptI",
    "action": "exact",
    "input": "https://www.ciyundata.com/recommend/ojJqDR41SptI",
    "output": "https://www.ciyundata.com"
  },
  {
    "id": "aff-117",
    "merchant": "Faconhost",
    "host": "client.faconhost.com",
    "action": "query",
    "keys": [
      "a"
    ],
    "prefix": "/order/"
  },
  {
    "id": "aff-118",
    "merchant": "DataWave",
    "host": "datawave.sh",
    "path": "/console",
    "action": "query",
    "keys": [
      "affId"
    ]
  },
  {
    "id": "aff-119",
    "merchant": "LeiKwan Host(利群主机)",
    "host": "buy.leikwanhost.com",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-120",
    "merchant": "学长网络",
    "host": "xuezhangvps.shop",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-121",
    "merchant": "MoonVM",
    "host": "store.moonvm.com",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-122",
    "merchant": "Residential-Service",
    "host": "residential-service.com",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-123",
    "merchant": "RivenCloud(极云)",
    "host": "portal.sa.net",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-124",
    "merchant": "SynexVM",
    "host": "www.synexvm.com",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-125",
    "merchant": "AetherCloud",
    "host": "billing.aethercloud.io",
    "path": "/",
    "action": "query",
    "keys": [
      "ref"
    ]
  },
  {
    "id": "aff-126",
    "merchant": "NMCloud(牛马云)",
    "host": "nmcloud.cc",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-127",
    "merchant": "VIRCS(威尔克斯)",
    "host": "www.vircs.com",
    "path": "/welcome",
    "action": "query",
    "keys": [
      "vcd"
    ]
  },
  {
    "id": "aff-128",
    "merchant": "TapHip",
    "host": "taphip.com",
    "path": "/aff.php",
    "action": "query",
    "keys": [
      "aff"
    ]
  },
  {
    "id": "aff-129",
    "merchant": "Nuyek",
    "host": "nuyek.com",
    "action": "query",
    "keys": [
      "aff"
    ],
    "pattern": "^/shop/cart/add/[0-9]+$"
  }
];
