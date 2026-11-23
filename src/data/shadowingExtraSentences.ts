/**
 * More model sentences for Shadowing, 15 for each HSK level.
 * The topics are daily life, study, work and society. The sentences are
 * written for this app.
 */
export interface ShadowingExtraSentence {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export const SHADOWING_EXTRA_SENTENCES: ShadowingExtraSentence[] = [
  // HSK 1
  { level: 1, hanzi: '你叫什么名字？', pinyin: 'Nǐ jiào shénme míngzi?', meaning: 'Bạn tên là gì?' },
  { level: 1, hanzi: '我今年二十岁。', pinyin: 'Wǒ jīnnián èrshí suì.', meaning: 'Năm nay tôi hai mươi tuổi.' },
  { level: 1, hanzi: '我爸爸是医生。', pinyin: 'Wǒ bàba shì yīshēng.', meaning: 'Bố tôi là bác sĩ.' },
  { level: 1, hanzi: '你喜欢吃米饭吗？', pinyin: 'Nǐ xǐhuan chī mǐfàn ma?', meaning: 'Bạn có thích ăn cơm không?' },
  { level: 1, hanzi: '今天天气很好。', pinyin: 'Jīntiān tiānqì hěn hǎo.', meaning: 'Hôm nay thời tiết rất đẹp.' },
  { level: 1, hanzi: '我们去商店买东西吧。', pinyin: 'Wǒmen qù shāngdiàn mǎi dōngxi ba.', meaning: 'Chúng ta đi cửa hàng mua đồ nhé.' },
  { level: 1, hanzi: '我不会说英语。', pinyin: 'Wǒ bú huì shuō Yīngyǔ.', meaning: 'Tôi không biết nói tiếng Anh.' },
  { level: 1, hanzi: '桌子上有一本书。', pinyin: 'Zhuōzi shang yǒu yì běn shū.', meaning: 'Trên bàn có một quyển sách.' },
  { level: 1, hanzi: '请坐，喝杯茶吧。', pinyin: 'Qǐng zuò, hē bēi chá ba.', meaning: 'Mời ngồi, uống chén trà nhé.' },
  { level: 1, hanzi: '你的朋友在哪儿？', pinyin: 'Nǐ de péngyou zài nǎr?', meaning: 'Bạn của bạn ở đâu?' },
  { level: 1, hanzi: '我女儿很喜欢小猫。', pinyin: 'Wǒ nǚ\'ér hěn xǐhuan xiǎo māo.', meaning: 'Con gái tôi rất thích mèo con.' },
  { level: 1, hanzi: '明天下午我去医院。', pinyin: 'Míngtiān xiàwǔ wǒ qù yīyuàn.', meaning: 'Chiều mai tôi đi bệnh viện.' },
  { level: 1, hanzi: '对不起，我来晚了。', pinyin: 'Duìbuqǐ, wǒ lái wǎn le.', meaning: 'Xin lỗi, tôi đến muộn.' },
  { level: 1, hanzi: '没关系，请进。', pinyin: 'Méi guānxi, qǐng jìn.', meaning: 'Không sao, mời vào.' },
  { level: 1, hanzi: '我坐出租车回家。', pinyin: 'Wǒ zuò chūzūchē huí jiā.', meaning: 'Tôi đi taxi về nhà.' },

  // HSK 2
  { level: 2, hanzi: '你周末一般做什么？', pinyin: 'Nǐ zhōumò yìbān zuò shénme?', meaning: 'Cuối tuần bạn thường làm gì?' },
  { level: 2, hanzi: '我觉得这件衣服有点儿贵。', pinyin: 'Wǒ juéde zhè jiàn yīfu yǒudiǎnr guì.', meaning: 'Tôi thấy bộ quần áo này hơi đắt.' },
  { level: 2, hanzi: '从这儿到火车站要多长时间？', pinyin: 'Cóng zhèr dào huǒchēzhàn yào duō cháng shíjiān?', meaning: 'Từ đây đến ga tàu mất bao lâu?' },
  { level: 2, hanzi: '他跑步跑得非常快。', pinyin: 'Tā pǎobù pǎo de fēicháng kuài.', meaning: 'Anh ấy chạy rất nhanh.' },
  { level: 2, hanzi: '外面下雨了，别忘了带伞。', pinyin: 'Wàimiàn xià yǔ le, bié wàng le dài sǎn.', meaning: 'Ngoài trời mưa rồi, đừng quên mang ô.' },
  { level: 2, hanzi: '我已经两年没回家了。', pinyin: 'Wǒ yǐjīng liǎng nián méi huí jiā le.', meaning: 'Tôi đã hai năm chưa về nhà.' },
  { level: 2, hanzi: '这个房间比那个大一点儿。', pinyin: 'Zhège fángjiān bǐ nàge dà yìdiǎnr.', meaning: 'Phòng này lớn hơn phòng kia một chút.' },
  { level: 2, hanzi: '你可以帮我介绍一下吗？', pinyin: 'Nǐ kěyǐ bāng wǒ jièshào yíxià ma?', meaning: 'Bạn có thể giới thiệu giúp tôi một chút không?' },
  { level: 2, hanzi: '我们一起去机场接她吧。', pinyin: 'Wǒmen yìqǐ qù jīchǎng jiē tā ba.', meaning: 'Chúng ta cùng ra sân bay đón cô ấy nhé.' },
  { level: 2, hanzi: '服务员，请给我们两杯咖啡。', pinyin: 'Fúwùyuán, qǐng gěi wǒmen liǎng bēi kāfēi.', meaning: 'Em ơi, cho chúng tôi hai cốc cà phê.' },
  { level: 2, hanzi: '因为身体不舒服，所以他没去上班。', pinyin: 'Yīnwèi shēntǐ bù shūfu, suǒyǐ tā méi qù shàngbān.', meaning: 'Vì người không khỏe nên anh ấy không đi làm.' },
  { level: 2, hanzi: '我正在准备明天的考试。', pinyin: 'Wǒ zhèngzài zhǔnbèi míngtiān de kǎoshì.', meaning: 'Tôi đang chuẩn bị cho kỳ thi ngày mai.' },
  { level: 2, hanzi: '你穿这件红色的很漂亮。', pinyin: 'Nǐ chuān zhè jiàn hóngsè de hěn piàoliang.', meaning: 'Bạn mặc chiếc màu đỏ này rất đẹp.' },
  { level: 2, hanzi: '左边那个高高的男人是我哥哥。', pinyin: 'Zuǒbian nàge gāogāo de nánrén shì wǒ gēge.', meaning: 'Người đàn ông cao cao bên trái là anh trai tôi.' },
  { level: 2, hanzi: '晚上我们去看电影，怎么样？', pinyin: 'Wǎnshang wǒmen qù kàn diànyǐng, zěnmeyàng?', meaning: 'Tối nay chúng ta đi xem phim, thế nào?' },

  // HSK 3
  { level: 3, hanzi: '我把作业忘在家里了。', pinyin: 'Wǒ bǎ zuòyè wàng zài jiā lǐ le.', meaning: 'Tôi để quên bài tập ở nhà rồi.' },
  { level: 3, hanzi: '这家饭馆的菜又便宜又好吃。', pinyin: 'Zhè jiā fànguǎn de cài yòu piányi yòu hǎochī.', meaning: 'Món ăn ở quán này vừa rẻ vừa ngon.' },
  { level: 3, hanzi: '你最好先检查一下再交。', pinyin: 'Nǐ zuìhǎo xiān jiǎnchá yíxià zài jiāo.', meaning: 'Bạn nên kiểm tra lại trước rồi hãy nộp.' },
  { level: 3, hanzi: '我一边听音乐，一边打扫房间。', pinyin: 'Wǒ yìbiān tīng yīnyuè, yìbiān dǎsǎo fángjiān.', meaning: 'Tôi vừa nghe nhạc vừa dọn phòng.' },
  { level: 3, hanzi: '除了汉语以外，他还会说日语。', pinyin: 'Chúle Hànyǔ yǐwài, tā hái huì shuō Rìyǔ.', meaning: 'Ngoài tiếng Trung, anh ấy còn biết nói tiếng Nhật.' },
  { level: 3, hanzi: '我的手机被弟弟弄坏了。', pinyin: 'Wǒ de shǒujī bèi dìdi nònghuài le.', meaning: 'Điện thoại của tôi bị em trai làm hỏng rồi.' },
  { level: 3, hanzi: '你放心吧，我一定按时完成。', pinyin: 'Nǐ fàngxīn ba, wǒ yídìng ànshí wánchéng.', meaning: 'Bạn yên tâm, tôi nhất định hoàn thành đúng hạn.' },
  { level: 3, hanzi: '这条街晚上特别热闹。', pinyin: 'Zhè tiáo jiē wǎnshang tèbié rènao.', meaning: 'Con phố này buổi tối đặc biệt náo nhiệt.' },
  { level: 3, hanzi: '我对中国历史很感兴趣。', pinyin: 'Wǒ duì Zhōngguó lìshǐ hěn gǎn xìngqù.', meaning: 'Tôi rất hứng thú với lịch sử Trung Quốc.' },
  { level: 3, hanzi: '只要多练习，你的发音就会越来越好。', pinyin: 'Zhǐyào duō liànxí, nǐ de fāyīn jiù huì yuè lái yuè hǎo.', meaning: 'Chỉ cần luyện nhiều, phát âm của bạn sẽ ngày càng tốt.' },
  { level: 3, hanzi: '我差点儿错过了最后一班车。', pinyin: 'Wǒ chàdiǎnr cuòguò le zuìhòu yì bān chē.', meaning: 'Tôi suýt nữa lỡ chuyến xe cuối cùng.' },
  { level: 3, hanzi: '请把空调打开，房间里太热了。', pinyin: 'Qǐng bǎ kōngtiáo dǎkāi, fángjiān lǐ tài rè le.', meaning: 'Làm ơn bật điều hòa, trong phòng nóng quá.' },
  { level: 3, hanzi: '他刚才还在这儿，现在不知道去哪儿了。', pinyin: 'Tā gāngcái hái zài zhèr, xiànzài bù zhīdào qù nǎr le.', meaning: 'Vừa nãy anh ấy còn ở đây, giờ không biết đi đâu rồi.' },
  { level: 3, hanzi: '周末我打算跟朋友去爬山。', pinyin: 'Zhōumò wǒ dǎsuàn gēn péngyou qù pá shān.', meaning: 'Cuối tuần tôi định đi leo núi với bạn.' },
  { level: 3, hanzi: '虽然很累，但是我很开心。', pinyin: 'Suīrán hěn lèi, dànshì wǒ hěn kāixīn.', meaning: 'Tuy rất mệt nhưng tôi rất vui.' },

  // HSK 4
  { level: 4, hanzi: '无论遇到什么困难，我们都不能放弃。', pinyin: 'Wúlùn yùdào shénme kùnnan, wǒmen dōu bù néng fàngqì.', meaning: 'Dù gặp khó khăn gì, chúng ta cũng không được bỏ cuộc.' },
  { level: 4, hanzi: '既然你已经决定了，我就支持你。', pinyin: 'Jìrán nǐ yǐjīng juédìng le, wǒ jiù zhīchí nǐ.', meaning: 'Bạn đã quyết định rồi thì tôi ủng hộ bạn.' },
  { level: 4, hanzi: '这份工作不但工资高，而且离家很近。', pinyin: 'Zhè fèn gōngzuò búdàn gōngzī gāo, érqiě lí jiā hěn jìn.', meaning: 'Công việc này không những lương cao mà còn gần nhà.' },
  { level: 4, hanzi: '他忙得连吃饭的时间都没有。', pinyin: 'Tā máng de lián chī fàn de shíjiān dōu méiyǒu.', meaning: 'Anh ấy bận đến mức không có cả thời gian ăn cơm.' },
  { level: 4, hanzi: '面试的时候一定要注意自己的态度。', pinyin: 'Miànshì de shíhou yídìng yào zhùyì zìjǐ de tàidu.', meaning: 'Khi phỏng vấn nhất định phải chú ý thái độ của mình.' },
  { level: 4, hanzi: '按照规定，这里不允许抽烟。', pinyin: 'Ànzhào guīdìng, zhèlǐ bù yǔnxǔ chōuyān.', meaning: 'Theo quy định, ở đây không được hút thuốc.' },
  { level: 4, hanzi: '经过大家的努力，问题终于解决了。', pinyin: 'Jīngguò dàjiā de nǔlì, wèntí zhōngyú jiějué le.', meaning: 'Nhờ sự cố gắng của mọi người, vấn đề cuối cùng đã được giải quyết.' },
  { level: 4, hanzi: '这本小说的内容非常吸引人。', pinyin: 'Zhè běn xiǎoshuō de nèiróng fēicháng xīyǐn rén.', meaning: 'Nội dung cuốn tiểu thuyết này rất cuốn hút.' },
  { level: 4, hanzi: '我们应该互相理解，互相帮助。', pinyin: 'Wǒmen yīnggāi hùxiāng lǐjiě, hùxiāng bāngzhù.', meaning: 'Chúng ta nên hiểu nhau và giúp đỡ lẫn nhau.' },
  { level: 4, hanzi: '你难道不知道明天要考试吗？', pinyin: 'Nǐ nándào bù zhīdào míngtiān yào kǎoshì ma?', meaning: 'Chẳng lẽ bạn không biết mai phải thi sao?' },
  { level: 4, hanzi: '即使再忙，也要按时吃饭。', pinyin: 'Jíshǐ zài máng, yě yào ànshí chī fàn.', meaning: 'Cho dù bận đến đâu cũng phải ăn đúng giờ.' },
  { level: 4, hanzi: '网上购物越来越受欢迎了。', pinyin: 'Wǎngshang gòuwù yuè lái yuè shòu huānyíng le.', meaning: 'Mua sắm trên mạng ngày càng được ưa chuộng.' },
  { level: 4, hanzi: '这件事我得跟家人商量一下。', pinyin: 'Zhè jiàn shì wǒ děi gēn jiārén shāngliang yíxià.', meaning: 'Việc này tôi phải bàn với gia đình một chút.' },
  { level: 4, hanzi: '他的建议给了我很大的启发。', pinyin: 'Tā de jiànyì gěi le wǒ hěn dà de qǐfā.', meaning: 'Lời khuyên của anh ấy gợi mở cho tôi rất nhiều.' },
  { level: 4, hanzi: '保持好心情对健康很重要。', pinyin: 'Bǎochí hǎo xīnqíng duì jiànkāng hěn zhòngyào.', meaning: 'Giữ tâm trạng tốt rất quan trọng với sức khỏe.' },

  // HSK 5
  { level: 5, hanzi: '与其抱怨环境，不如改变自己。', pinyin: 'Yǔqí bàoyuàn huánjìng, bùrú gǎibiàn zìjǐ.', meaning: 'Thay vì than phiền hoàn cảnh, chẳng bằng thay đổi bản thân.' },
  { level: 5, hanzi: '他之所以成功，是因为从不轻易放弃。', pinyin: 'Tā zhīsuǒyǐ chénggōng, shì yīnwèi cóng bù qīngyì fàngqì.', meaning: 'Anh ấy thành công là vì không bao giờ dễ dàng bỏ cuộc.' },
  { level: 5, hanzi: '我宁可多花点儿钱，也不想浪费时间。', pinyin: 'Wǒ nìngkě duō huā diǎnr qián, yě bù xiǎng làngfèi shíjiān.', meaning: 'Tôi thà tốn thêm chút tiền chứ không muốn phí thời gian.' },
  { level: 5, hanzi: '没想到他竟然一个人完成了全部任务。', pinyin: 'Méi xiǎngdào tā jìngrán yí gè rén wánchéng le quánbù rènwu.', meaning: 'Không ngờ anh ấy lại một mình hoàn thành toàn bộ nhiệm vụ.' },
  { level: 5, hanzi: '这个决定对公司的发展有着重要的意义。', pinyin: 'Zhège juédìng duì gōngsī de fāzhǎn yǒuzhe zhòngyào de yìyì.', meaning: 'Quyết định này có ý nghĩa quan trọng đối với sự phát triển của công ty.' },
  { level: 5, hanzi: '读书不仅能增长知识，还能开阔眼界。', pinyin: 'Dúshū bùjǐn néng zēngzhǎng zhīshi, hái néng kāikuò yǎnjiè.', meaning: 'Đọc sách không chỉ tăng hiểu biết mà còn mở rộng tầm nhìn.' },
  { level: 5, hanzi: '面对压力，学会调整心态非常关键。', pinyin: 'Miànduì yālì, xuéhuì tiáozhěng xīntài fēicháng guānjiàn.', meaning: 'Đối mặt với áp lực, biết điều chỉnh tâm lý là rất then chốt.' },
  { level: 5, hanzi: '这次活动吸引了来自各地的志愿者。', pinyin: 'Zhè cì huódòng xīyǐn le láizì gèdì de zhìyuànzhě.', meaning: 'Hoạt động lần này thu hút tình nguyện viên từ khắp nơi.' },
  { level: 5, hanzi: '我本来想出去走走，结果下起了大雨。', pinyin: 'Wǒ běnlái xiǎng chūqu zǒuzou, jiéguǒ xià qǐ le dà yǔ.', meaning: 'Tôi vốn định ra ngoài dạo, ai ngờ trời đổ mưa to.' },
  { level: 5, hanzi: '保护环境是每个人应尽的责任。', pinyin: 'Bǎohù huánjìng shì měi gè rén yīng jìn de zérèn.', meaning: 'Bảo vệ môi trường là trách nhiệm mỗi người phải làm.' },
  { level: 5, hanzi: '只有不断学习，才能跟上时代的变化。', pinyin: 'Zhǐyǒu búduàn xuéxí, cái néng gēnshang shídài de biànhuà.', meaning: 'Chỉ có không ngừng học hỏi mới theo kịp sự thay đổi của thời đại.' },
  { level: 5, hanzi: '他说话很幽默，大家都被他逗笑了。', pinyin: 'Tā shuōhuà hěn yōumò, dàjiā dōu bèi tā dòuxiào le.', meaning: 'Anh ấy nói chuyện rất hài hước, ai cũng bị anh ấy chọc cười.' },
  { level: 5, hanzi: '这家企业一直很重视产品的质量。', pinyin: 'Zhè jiā qǐyè yìzhí hěn zhòngshì chǎnpǐn de zhìliàng.', meaning: 'Doanh nghiệp này luôn rất coi trọng chất lượng sản phẩm.' },
  { level: 5, hanzi: '时间过得真快，转眼又到年底了。', pinyin: 'Shíjiān guò de zhēn kuài, zhuǎnyǎn yòu dào niándǐ le.', meaning: 'Thời gian trôi nhanh thật, chớp mắt lại đến cuối năm.' },
  { level: 5, hanzi: '我们必须在规定的时间内提交报告。', pinyin: 'Wǒmen bìxū zài guīdìng de shíjiān nèi tíjiāo bàogào.', meaning: 'Chúng ta phải nộp báo cáo trong thời gian quy định.' },

  // HSK 6
  { level: 6, hanzi: '这一现象引起了社会各界的广泛关注。', pinyin: 'Zhè yí xiànxiàng yǐnqǐ le shèhuì gèjiè de guǎngfàn guānzhù.', meaning: 'Hiện tượng này đã gây sự quan tâm rộng rãi của các giới trong xã hội.' },
  { level: 6, hanzi: '他非但没有生气，反而笑着安慰我。', pinyin: 'Tā fēidàn méiyǒu shēngqì, fǎn\'ér xiàozhe ānwèi wǒ.', meaning: 'Anh ấy không những không giận mà còn cười an ủi tôi.' },
  { level: 6, hanzi: '由于准备充分，这次谈判进行得十分顺利。', pinyin: 'Yóuyú zhǔnbèi chōngfèn, zhè cì tánpàn jìnxíng de shífēn shùnlì.', meaning: 'Nhờ chuẩn bị kỹ, cuộc đàm phán lần này diễn ra rất suôn sẻ.' },
  { level: 6, hanzi: '大人都解决不了，何况一个孩子呢？', pinyin: 'Dàren dōu jiějué bù liǎo, hékuàng yí gè háizi ne?', meaning: 'Người lớn còn không giải quyết được, huống hồ một đứa trẻ?' },
  { level: 6, hanzi: '出门前多检查一遍，以免落下东西。', pinyin: 'Chūmén qián duō jiǎnchá yí biàn, yǐmiǎn làxià dōngxi.', meaning: 'Trước khi ra ngoài kiểm tra thêm một lượt để khỏi bỏ quên đồ.' },
  { level: 6, hanzi: '他这样做无非是想证明自己的能力。', pinyin: 'Tā zhèyàng zuò wúfēi shì xiǎng zhèngmíng zìjǐ de nénglì.', meaning: 'Anh ấy làm vậy chẳng qua là muốn chứng minh năng lực của mình.' },
  { level: 6, hanzi: '这家公司以创新为核心竞争力。', pinyin: 'Zhè jiā gōngsī yǐ chuàngxīn wéi héxīn jìngzhēnglì.', meaning: 'Công ty này lấy đổi mới làm năng lực cạnh tranh cốt lõi.' },
  { level: 6, hanzi: '在全球化的背景下，跨文化交流显得尤为重要。', pinyin: 'Zài quánqiúhuà de bèijǐng xià, kuà wénhuà jiāoliú xiǎnde yóuwéi zhòngyào.', meaning: 'Trong bối cảnh toàn cầu hóa, giao lưu xuyên văn hóa càng trở nên quan trọng.' },
  { level: 6, hanzi: '面对突如其来的变化，他显得从容不迫。', pinyin: 'Miànduì tūrúqílái de biànhuà, tā xiǎnde cóngróng búpò.', meaning: 'Trước thay đổi bất ngờ, anh ấy tỏ ra ung dung bình tĩnh.' },
  { level: 6, hanzi: '这项政策的实施将有助于缩小城乡差距。', pinyin: 'Zhè xiàng zhèngcè de shíshī jiāng yǒuzhù yú suōxiǎo chéngxiāng chājù.', meaning: 'Việc thực hiện chính sách này sẽ giúp thu hẹp khoảng cách thành thị và nông thôn.' },
  { level: 6, hanzi: '学习语言贵在坚持，不可半途而废。', pinyin: 'Xuéxí yǔyán guì zài jiānchí, bù kě bàntú\'érfèi.', meaning: 'Học ngôn ngữ quý ở sự kiên trì, không được bỏ dở giữa chừng.' },
  { level: 6, hanzi: '凡是亲身经历过的人，都不会忘记那一天。', pinyin: 'Fánshì qīnshēn jīnglì guo de rén, dōu bú huì wàngjì nà yì tiān.', meaning: 'Hễ ai từng trực tiếp trải qua đều sẽ không quên ngày hôm đó.' },
  { level: 6, hanzi: '他的观点虽然新颖，但缺乏足够的依据。', pinyin: 'Tā de guāndiǎn suīrán xīnyǐng, dàn quēfá zúgòu de yījù.', meaning: 'Quan điểm của anh ấy tuy mới mẻ nhưng thiếu căn cứ đầy đủ.' },
  { level: 6, hanzi: '这部作品深刻地反映了那个时代的社会风貌。', pinyin: 'Zhè bù zuòpǐn shēnkè de fǎnyìng le nàge shídài de shèhuì fēngmào.', meaning: 'Tác phẩm này phản ánh sâu sắc diện mạo xã hội của thời đại đó.' },
  { level: 6, hanzi: '只不过是一点小误会而已，不必放在心上。', pinyin: 'Zhǐbúguò shì yìdiǎn xiǎo wùhuì éryǐ, búbì fàng zài xīn shang.', meaning: 'Chẳng qua chỉ là chút hiểu lầm nhỏ thôi, không cần để bụng.' },
];
