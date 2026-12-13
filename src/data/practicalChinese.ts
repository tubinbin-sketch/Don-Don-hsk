/** Short paired notes. Do not infer synonyms from shared dictionary translations. */
const pairs = [
  ['高兴', '开心', '高兴 thường dùng khi gặp ai hoặc nhận tin vui. 开心 thân mật hơn khi nói về một trải nghiệm vui vẻ.', '很高兴认识你。', 'Rất vui được làm quen với bạn.'],
  ['漂亮', '美丽', '漂亮 hay dùng trong lời khen trực tiếp. 美丽 trang trọng hơn, thường tả phong cảnh.', '这条裙子真漂亮！', 'Chiếc váy này đẹp thật!'],
  ['知道', '了解', '知道 là biết một thông tin. 了解 nhấn mạnh mức độ hiểu về người hoặc việc.', '我知道他，但不了解他。', 'Tôi biết anh ấy nhưng chưa hiểu rõ anh ấy.'],
  ['觉得', '认为', '觉得 thiên về cảm nhận. 认为 thường dùng khi nêu quan điểm có cân nhắc.', '我觉得这里有点儿冷。', 'Tôi thấy ở đây hơi lạnh.'],
  ['帮助', '帮忙', '帮助 có thể đứng ngay trước tên người. Với 帮忙, đặt người được giúp xen giữa 帮 và 忙.', '请帮我一个忙。', 'Làm ơn giúp tôi một việc.'],
  ['突然', '忽然', 'Cả hai đều chỉ sự bất ngờ. Chỉ 突然 dùng được sau 很 để làm vị ngữ.', '这个消息来得很突然。', 'Tin này đến rất đột ngột.'],
  ['常常', '经常', 'Cả hai đều diễn tả việc lặp lại. 经常 còn có thể bổ nghĩa cho danh từ trong 经常的事.', '我常常坐地铁上班。', 'Tôi thường đi tàu điện ngầm đi làm.'],
  ['打算', '计划', '打算 thường là ý định cá nhân. 计划 có thể là bản kế hoạch gồm nhiều bước.', '你周末打算做什么？', 'Cuối tuần bạn định làm gì?'],
  ['马上', '立刻', '马上 dùng tự nhiên khi hẹn sẽ làm ngay. 立刻 nhấn mạnh hành động tức thì.', '我马上到。', 'Tôi đến ngay.'],
  ['安静', '宁静', '安静 chỉ trạng thái yên lặng. 宁静 gợi vẻ yên bình của cảnh vật hoặc tâm hồn.', '请保持安静。', 'Xin giữ yên lặng.'],
  ['学习', '学', '学 thường đi trực tiếp với kỹ năng. 学习 cũng có thể chỉ hoạt động học tập nói chung.', '我在学做饭。', 'Tôi đang học nấu ăn.'],
  ['工作', '上班', '工作 có thể là công việc hoặc làm việc. 上班 chỉ đi làm hay vào ca.', '我每天九点上班。', 'Mỗi ngày tôi vào làm lúc chín giờ.'],
  ['旅行', '旅游', '旅行 nhấn vào chuyến đi. 旅游 thường gợi mục đích tham quan, nghỉ ngơi.', '这是我第一次出国旅行。', 'Đây là lần đầu tôi đi nước ngoài.'],
  ['朋友', '好友', '朋友 là bạn nói chung. 好友 thường chỉ bạn thân hoặc bạn trong danh sách liên hệ.', '我们是多年的好友。', 'Chúng tôi là bạn thân nhiều năm.'],
  ['出租车', '的士', '出租车 thông dụng ở Trung Quốc đại lục. 的士 thường gặp tại Hồng Kông và một số vùng phía nam.', '我们坐出租车去吧。', 'Mình đi taxi nhé.'],
  ['自行车', '单车', '自行车 là cách nói phổ thông. 单车 thường gặp trong 共享单车, xe đạp dùng chung.', '我骑自行车去学校。', 'Tôi đạp xe đến trường.'],
  ['饭店', '餐厅', '餐厅 là nhà hàng hoặc phòng ăn. 饭店 còn có thể chỉ khách sạn, tùy tên địa điểm.', '餐厅在二楼。', 'Nhà hàng ở tầng hai.'],
  ['谢谢', '感谢', '谢谢 dùng trực tiếp trong giao tiếp. 感谢 trang trọng hơn khi bày tỏ lòng biết ơn.', '感谢您的帮助。', 'Cảm ơn sự giúp đỡ của anh chị.'],
  ['十分', '非常', 'Cả hai có thể mang nghĩa rất. 十分 còn có nghĩa là mười phút khi đọc giờ.', '今天非常热。', 'Hôm nay rất nóng.'],
  ['买', '购买', '买 dùng khi trò chuyện. 购买 phổ biến trong thông báo và hướng dẫn đặt hàng.', '我想买一张票。', 'Tôi muốn mua một vé.'],
] as const;
const opposite = [
  ['买','卖'], ['来','去'], ['上','下'], ['左','右'], ['前','后'], ['开','关'], ['进','出'],
  ['高','低'], ['大','小'], ['长','短'], ['近','远'], ['多','少'], ['好','坏'], ['早','晚'],
  ['慢','快'], ['新','旧'], ['冷','热'], ['贵','便宜'], ['漂亮','丑'], ['高兴','难过'],
  ['喜欢','讨厌'], ['安静','吵闹'], ['干净','脏'], ['容易','难'], ['忙','闲'], ['轻','重'],
  ['开始','结束'], ['成功','失败'], ['记得','忘记'], ['同意','反对'], ['安全','危险'],
  ['认真','马虎'], ['明白','糊涂'], ['高兴','伤心'], ['白天','黑夜'],
  ['清楚','模糊'], ['简单','复杂'], ['进步','退步'], ['有','没有'],
];
const counters = [
  ['杯 bēi cốc', '水 茶 咖啡 牛奶'],
  ['瓶 píng chai', '水 牛奶 啤酒 饮料'],
  ['碗 wǎn bát', '米饭 面条 汤 粥'],
  ['个 ge cái, quả', '苹果 鸡蛋 包子 西瓜 杯子 书包'], ['个 ge người', '朋友 学生'], ['个 ge lượng từ chung', '家庭'],
  ['辆 liàng chiếc', '电车 自行车 出租车 公共汽车 汽车'],
  ['架 jià chiếc', '飞机 钢琴'], ['艘 sōu chiếc', '船'], ['列 liè đoàn', '地铁 火车'],
  ['根 gēn quả, chiếc', '香蕉 筷子 绳子'], ['张 zhāng tấm, chiếc', '地图 课桌 床 票 纸 桌子 照片'],
  ['本 běn quyển', '书 词典 杂志 护照'], ['支 zhī cây', '笔 铅笔 毛笔'],
  ['台 tái chiếc máy', '电脑 冰箱 空调 洗衣机 电视 相机 手机'],
  ['把 bǎ chiếc', '雨伞 椅子 钥匙 刀'], ['双 shuāng đôi', '鞋 筷子 袜子 手'],
  ['顶 dǐng chiếc', '帽子'], ['副 fù cặp', '眼镜 手套'], ['块 kuài chiếc, miếng', '手表 蛋糕 西瓜'],
  ['只 zhī con', '熊猫 狗 猫 鸟 兔子 羊 鸡'], ['条 tiáo con, chiếc', '鱼 龙 狗 裤子 路'],
  ['匹 pǐ con', '马'], ['头 tóu con', '大象 牛 猪'], ['棵 kē cây', '树'],
  ['朵 duǒ đóa', '花 云'], ['颗 kē ngôi, hạt', '星星 牙齿 糖'],
  ['座 zuò tòa, khu', '车站 花园 山 桥'], ['间 jiān phòng', '教室 房间 餐厅'],
  ['扇 shàn cánh', '门 窗户'], ['盏 zhǎn ngọn', '灯'], ['套 tào bộ', '沙发'],
  ['位 wèi vị', '老师 医生 护士 司机 厨师 农民 警察 记者 画家 歌手 服务员 朋友 客人'],
];
export function practicalChinese(word: string) {
  const near = pairs.find(([a,b]) => a === word || b === word);
  return {
    near: near && { other: near[0] === word ? near[1] : near[0], note: near[2], example: near[3], meaning: near[4] },
    antonyms: [...new Set(opposite.flatMap(([a,b]) => a === word ? [b] : b === word ? [a] : []))],
    measures: counters.filter(([,words]) => words.split(' ').includes(word)).map(([label]) => {
      const [char, sound, ...meaning] = label.split(' ');
      return { char, sound, meaning: meaning.join(' '), example: '一' + char + word };
    }),
  };
}
