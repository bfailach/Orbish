import { helper, tr } from "./texts.js";

// What the lessons teach. The goals and the phrases are written by hand, so that
// what is learned by heart does not depend on the language model. Each lesson starts with
// # level | id | title | goal | who is played, and has five phrases:
// English | Italian | French | Chinese | pinyin.

const TEXT = `
# A0 | hello | Say hello | Greet someone, ask how they are, and say goodbye. | a friendly neighbour on the stairs
Good morning! | Buongiorno! | Bonjour ! | 早上好！ | Zǎoshang hǎo!
How are you? | Come stai? | Comment vas-tu ? | 你好吗？ | Nǐ hǎo ma?
I'm fine, thank you. | Sto bene, grazie. | Je vais bien, merci. | 我很好，谢谢。 | Wǒ hěn hǎo, xièxie.
And you? | E tu? | Et toi ? | 你呢？ | Nǐ ne?
See you tomorrow! | A domani! | À demain ! | 明天见！ | Míngtiān jiàn!
# A0 | slower | Ask them to slow down | Say that you do not understand, and get a word repeated and explained. | a fast-talking person at the next café table
I don't understand. | Non capisco. | Je ne comprends pas. | 我听不懂。 | Wǒ tīngbùdǒng.
More slowly, please. | Più lentamente, per favore. | Plus lentement, s'il vous plaît. | 请说慢一点。 | Qǐng shuō màn yìdiǎn.
Can you repeat that? | Può ripetere? | Vous pouvez répéter ? | 你可以再说一遍吗？ | Nǐ kěyǐ zài shuō yí biàn ma?
What does it mean? | Che cosa significa? | Qu'est-ce que ça veut dire ? | 这是什么意思？ | Zhè shì shénme yìsi?
I speak a little. | Parlo un po'. | Je parle un peu. | 我会说一点。 | Wǒ huì shuō yìdiǎn.
# A0 | drink | Order a drink | Order something to drink, and say thank you. | the person behind a café counter
A coffee, please. | Un caffè, per favore. | Un café, s'il vous plaît. | 请给我一杯咖啡。 | Qǐng gěi wǒ yì bēi kāfēi.
I would like some water. | Vorrei dell'acqua. | Je voudrais de l'eau. | 我想要水。 | Wǒ xiǎngyào shuǐ.
With milk? | Con il latte? | Avec du lait ? | 要加牛奶吗？ | Yào jiā niúnǎi ma?
No sugar, thank you. | Senza zucchero, grazie. | Sans sucre, merci. | 不要糖，谢谢。 | Bú yào táng, xièxie.
That's all. | È tutto. | C'est tout. | 就这些。 | Jiù zhèxiē.
# A0 | price | What does it cost? | Ask what two things cost, and buy one of them. | a shopkeeper
How much does it cost? | Quanto costa? | Combien ça coûte ? | 多少钱？ | Duōshǎo qián?
It costs ten euros. | Costa dieci euro. | Ça coûte dix euros. | 这个十欧元。 | Zhège shí ōuyuán.
It's too expensive. | È troppo caro. | C'est trop cher. | 太贵了。 | Tài guì le.
I'll take this one. | Prendo questo. | Je prends celui-ci. | 我要这个。 | Wǒ yào zhège.
Can I pay by card? | Posso pagare con la carta? | Je peux payer par carte ? | 可以刷卡吗？ | Kěyǐ shuākǎ ma?
# A0 | where | Find the way | Ask where something is, and check that you understood. | a passer-by who knows the area well
Excuse me! | Mi scusi! | Excusez-moi ! | 不好意思！ | Bù hǎoyìsi!
Where is the station? | Dov'è la stazione? | Où est la gare ? | 车站在哪儿？ | Chēzhàn zài nǎr?
Is it far? | È lontano? | C'est loin ? | 远吗？ | Yuǎn ma?
On the right or on the left? | A destra o a sinistra? | À droite ou à gauche ? | 右边还是左边？ | Yòubiān háishì zuǒbiān?
I'm looking for the toilet. | Cerco il bagno. | Je cherche les toilettes. | 我在找洗手间。 | Wǒ zài zhǎo xǐshǒujiān.
# A0 | about-me | Say who you are | Say where you live and what you do, and ask the same. | another guest at a small party
Where do you live? | Dove abiti? | Où habites-tu ? | 你住在哪儿？ | Nǐ zhù zài nǎr?
I live in a small town. | Abito in una piccola città. | J'habite dans une petite ville. | 我住在一个小城市。 | Wǒ zhù zài yí gè xiǎo chéngshì.
What do you do for a living? | Che lavoro fai? | Qu'est-ce que tu fais dans la vie ? | 你做什么工作？ | Nǐ zuò shénme gōngzuò?
I work in an office. | Lavoro in un ufficio. | Je travaille dans un bureau. | 我在办公室工作。 | Wǒ zài bàngōngshì gōngzuò.
Nice to meet you. | Piacere di conoscerti. | Enchanté. | 很高兴认识你。 | Hěn gāoxìng rènshi nǐ.
# A0 | likes | Say what you like | Name two things that you like and one that you do not. | a curious classmate in a language course
I like music. | Mi piace la musica. | J'aime la musique. | 我喜欢音乐。 | Wǒ xǐhuan yīnyuè.
I don't like fish. | Non mi piace il pesce. | Je n'aime pas le poisson. | 我不喜欢吃鱼。 | Wǒ bù xǐhuan chī yú.
Do you like coffee? | Ti piace il caffè? | Tu aimes le café ? | 你喜欢喝咖啡吗？ | Nǐ xǐhuan hē kāfēi ma?
It tastes very good. | È molto buono. | C'est très bon. | 很好吃。 | Hěn hǎochī.
I prefer tea. | Preferisco il tè. | Je préfère le thé. | 我更喜欢喝茶。 | Wǒ gèng xǐhuan hēchá.
# A0 | when | Agree on a time | Agree with a friend on a day and an hour to meet. | a friend who is often busy
What time is it? | Che ore sono? | Quelle heure est-il ? | 现在几点？ | Xiànzài jǐdiǎn?
Are you free tomorrow? | Sei libero domani? | Tu es libre demain ? | 你明天有空吗？ | Nǐ míngtiān yǒu kòng ma?
At eight in the evening. | Alle otto di sera. | À huit heures du soir. | 晚上八点。 | Wǎnshang bā diǎn.
Today I can't. | Oggi non posso. | Aujourd'hui, je ne peux pas. | 今天不行。 | Jīntiān bùxíng.
See you on Saturday. | Ci vediamo sabato. | On se voit samedi. | 我们星期六见。 | Wǒmen xīngqīliù jiàn.
# A1 | day | Tell about your day | Describe an ordinary day, from morning to evening. | a new flatmate who wants to know your habits
I get up at seven. | Mi alzo alle sette. | Je me lève à sept heures. | 我七点起床。 | Wǒ qī diǎn qǐchuáng.
Then I have breakfast. | Poi faccio colazione. | Ensuite, je prends le petit déjeuner. | 然后我吃早饭。 | Ránhòu wǒ chī zǎofàn.
I start work at nine. | Comincio a lavorare alle nove. | Je commence à travailler à neuf heures. | 我九点开始工作。 | Wǒ jiǔ diǎn kāishǐ gōngzuò.
In the evening I cook at home. | La sera cucino a casa. | Le soir, je cuisine à la maison. | 晚上我在家做饭。 | Wǎnshang wǒ zài jiā zuòfàn.
I often go to bed late. | Vado spesso a letto tardi. | Je me couche souvent tard. | 我常常很晚睡觉。 | Wǒ chángcháng hěn wǎn shuìjiào.
# A1 | family | Talk about your people | Describe two people who matter to you, and ask about theirs. | a chatty hairdresser
I have an older brother. | Ho un fratello maggiore. | J'ai un grand frère. | 我有一个哥哥。 | Wǒ yǒu yí gè gēge.
She is two years younger than me. | Ha due anni meno di me. | Elle a deux ans de moins que moi. | 她比我小两岁。 | Tā bǐ wǒ xiǎo liǎng suì.
My parents live near here. | I miei genitori abitano qui vicino. | Mes parents habitent près d'ici. | 我父母住在附近。 | Wǒ fùmǔ zhù zài fùjìn.
Do you have children? | Hai figli? | Tu as des enfants ? | 你有孩子吗？ | Nǐ yǒu háizi ma?
We see each other every week. | Ci vediamo ogni settimana. | On se voit toutes les semaines. | 我们每个星期都见面。 | Wǒmen měi gè xīngqī dōu jiànmiàn.
# A1 | table | Get a table | Get a table, ask about one dish, and order. | a waiter on a full evening
A table for two, please. | Un tavolo per due, per favore. | Une table pour deux, s'il vous plaît. | 请给我们一张两个人的桌子。 | Qǐng gěi wǒmen yì zhāng liǎng gè rén de zhuōzi.
What do you recommend? | Che cosa mi consiglia? | Qu'est-ce que vous me conseillez ? | 你有什么推荐？ | Nǐ yǒu shénme tuījiàn?
What is in this dish? | Che cosa c'è in questo piatto? | Qu'est-ce qu'il y a dans ce plat ? | 这道菜里有什么？ | Zhè dào cài lǐ yǒu shénme?
I don't eat meat. | Non mangio carne. | Je ne mange pas de viande. | 我不吃肉。 | Wǒ bù chī ròu.
The bill, please. | Il conto, per favore. | L'addition, s'il vous plaît. | 请买单。 | Qǐng mǎidān.
# A1 | ticket | Buy a ticket | Buy the right ticket, and find out when it leaves. | a clerk at the ticket window
A ticket to the city centre, please. | Un biglietto per il centro, per favore. | Un billet pour le centre-ville, s'il vous plaît. | 请给我一张去市中心的票。 | Qǐng gěi wǒ yì zhāng qù shìzhōngxīn de piào.
What time does the next train leave? | A che ora parte il prossimo treno? | À quelle heure part le prochain train ? | 下一班火车几点开？ | Xià yì bān huǒchē jǐdiǎn kāi?
Do I have to change? | Devo cambiare? | Est-ce que je dois changer ? | 我需要换车吗？ | Wǒ xūyào huànchē ma?
How long does it take? | Quanto tempo ci vuole? | Combien de temps faut-il ? | 需要多长时间？ | Xūyào duōcháng shíjiān?
From which platform? | Da quale binario? | De quel quai ? | 在哪个站台？ | Zài nǎgè zhàntái?
# A1 | clothes | Try something on | Find something in your size, and say whether it fits. | a shop assistant with firm opinions
Can I try it on? | Posso provarlo? | Je peux l'essayer ? | 我可以试一下吗？ | Wǒ kěyǐ shì yíxià ma?
Do you have a larger size? | Ha una taglia più grande? | Vous avez une taille plus grande ? | 有大一点的吗？ | Yǒu dà yìdiǎn de ma?
It's too tight for me. | Mi sta troppo stretto. | C'est trop serré pour moi. | 我穿着太紧了。 | Wǒ chuān zhe tài jǐn le.
I like the blue one more. | Mi piace di più quello blu. | Je préfère le bleu. | 我更喜欢蓝色的。 | Wǒ gèng xǐhuan lánsè de.
I'm just looking, thank you. | Sto solo guardando, grazie. | Je regarde juste, merci. | 我只是看看，谢谢。 | Wǒ zhǐshì kànkan, xièxie.
# A1 | home | Describe where you live | Describe your home, and say what you like and what is missing. | a colleague who is looking for a flat
There are three rooms. | Ci sono tre stanze. | Il y a trois pièces. | 有三个房间。 | Yǒu sān gè fángjiān.
The kitchen is small but bright. | La cucina è piccola ma luminosa. | La cuisine est petite mais lumineuse. | 厨房很小，但是很亮。 | Chúfáng hěn xiǎo, dànshì hěn liàng.
I live on the second floor. | Abito al secondo piano. | J'habite au deuxième étage. | 我住在三楼。 | Wǒ zhù zài sān lóu.
There is a park near the house. | C'è un parco vicino a casa. | Il y a un parc près de la maison. | 房子附近有一个公园。 | Fángzi fùjìn yǒu yí gè gōngyuán.
There is no lift. | Non c'è l'ascensore. | Il n'y a pas d'ascenseur. | 没有电梯。 | Méiyǒu diàntī.
# A1 | unwell | Say what hurts | Say what is wrong and since when, and ask for something that helps. | a careful pharmacist
I don't feel well. | Non mi sento bene. | Je ne me sens pas bien. | 我不舒服。 | Wǒ bù shūfu.
I have a headache. | Ho mal di testa. | J'ai mal à la tête. | 我头疼。 | Wǒ tóuténg.
Since yesterday evening. | Da ieri sera. | Depuis hier soir. | 从昨天晚上开始。 | Cóng zuótiān wǎnshang kāishǐ.
How many times a day? | Quante volte al giorno? | Combien de fois par jour ? | 一天几次？ | Yì tiān jǐ cì?
I am allergic to nuts. | Sono allergico alla frutta a guscio. | Je suis allergique aux fruits à coque. | 我对坚果过敏。 | Wǒ duì jiānguǒ guòmǐn.
# A1 | plans | Make plans | Suggest something for the weekend, and agree on the details. | a friend who cannot decide
What are you doing this weekend? | Che cosa fai questo fine settimana? | Qu'est-ce que tu fais ce week-end ? | 你这个周末做什么？ | Nǐ zhège zhōumò zuò shénme?
I'm going to visit a friend. | Vado a trovare un amico. | Je vais rendre visite à un ami. | 我要去看一个朋友。 | Wǒ yào qù kàn yí gè péngyou.
Do you want to come with me? | Vuoi venire con me? | Tu veux venir avec moi ? | 你想跟我一起去吗？ | Nǐ xiǎng gēn wǒ yìqǐ qù ma?
Good idea! | Buona idea! | Bonne idée ! | 好主意！ | Hǎo zhǔyi!
Shall we meet in front of the cinema? | Ci vediamo davanti al cinema? | On se retrouve devant le cinéma ? | 我们在电影院门口见，好吗？ | Wǒmen zài diànyǐngyuàn ménkǒu jiàn, hǎo ma?
# A2 | yesterday | Tell what you did | Tell what you did yesterday, in the right order. | a friend who asks for every detail
Yesterday I went to the market. | Ieri sono andato al mercato. | Hier, je suis allé au marché. | 昨天我去了市场。 | Zuótiān wǒ qù le shìchǎng.
First I bought some fruit. | Prima ho comprato della frutta. | D'abord, j'ai acheté des fruits. | 我先买了水果。 | Wǒ xiān mǎi le shuǐguǒ.
Then I met a friend. | Poi ho incontrato un amico. | Puis j'ai rencontré un ami. | 然后我遇到了一个朋友。 | Ránhòu wǒ yùdào le yí gè péngyou.
We ate something together. | Abbiamo mangiato qualcosa insieme. | Nous avons mangé quelque chose ensemble. | 我们一起吃了点东西。 | Wǒmen yìqǐ chī le diǎn dōngxi.
I came home at midnight. | Sono tornato a casa a mezzanotte. | Je suis rentré à minuit. | 我半夜才回家。 | Wǒ bànyè cái huíjiā.
# A2 | used-to | Say how it used to be | Compare your life as a child with your life now. | an old man on a park bench who likes to remember
When I was a child, I lived in the countryside. | Da bambino abitavo in campagna. | Quand j'étais enfant, j'habitais à la campagne. | 小时候我住在农村。 | Xiǎoshíhou wǒ zhù zài nóngcūn.
We used to play outside every day. | Giocavamo fuori ogni giorno. | On jouait dehors tous les jours. | 我们以前每天都在外面玩。 | Wǒmen yǐqián měitiān dōu zài wàimiàn wán.
There was no internet. | Non c'era internet. | Il n'y avait pas d'internet. | 那时候没有网络。 | Nà shíhou méiyǒu wǎngluò.
Now everything has changed. | Adesso è cambiato tutto. | Maintenant, tout a changé. | 现在什么都变了。 | Xiànzài shénme dōu biàn le.
I don't do it any more. | Non lo faccio più. | Je ne le fais plus. | 我已经不这样做了。 | Wǒ yǐjīng bú zhèyàng zuò le.
# A2 | compare | Compare and choose | Compare two offers, and explain your choice. | someone at a bicycle rental
This one is cheaper than that one. | Questo costa meno di quello. | Celui-ci est moins cher que celui-là. | 这个比那个便宜。 | Zhège bǐ nàge piányi.
It is as comfortable as the other one. | È comodo come l'altro. | Il est aussi confortable que l'autre. | 这个跟那个一样舒服。 | Zhège gēn nàge yíyàng shūfu.
It's the best of all. | È il migliore di tutti. | C'est le meilleur de tous. | 这是最好的。 | Zhè shì zuìhǎo de.
What is the difference? | Qual è la differenza? | Quelle est la différence ? | 有什么区别？ | Yǒu shénme qūbié?
I'll take the lighter one. | Prendo quello più leggero. | Je prends le plus léger. | 我要轻一点的那个。 | Wǒ yào qīng yìdiǎn de nàge.
# A2 | room | Complain politely | Report a problem in your room, and agree on a solution. | the night receptionist of a small hotel
There is a problem with my room. | C'è un problema con la mia camera. | Il y a un problème avec ma chambre. | 我的房间有问题。 | Wǒ de fángjiān yǒu wèntí.
The heating doesn't work. | Il riscaldamento non funziona. | Le chauffage ne marche pas. | 暖气坏了。 | Nuǎnqì huài le.
Could you send someone? | Potrebbe mandare qualcuno? | Vous pourriez envoyer quelqu'un ? | 你能派人来看看吗？ | Nǐ néng pài rén lái kànkan ma?
I would like to change rooms. | Vorrei cambiare camera. | Je voudrais changer de chambre. | 我想换一个房间。 | Wǒ xiǎng huàn yí gè fángjiān.
I have already called twice. | Ho già chiamato due volte. | J'ai déjà appelé deux fois. | 我已经打了两次电话。 | Wǒ yǐjīng dǎ le liǎng cì diànhuà.
# A2 | phone | Make a phone call | Call to move an appointment, and confirm the new time. | the receptionist of a dental practice, on the phone
I'm calling about an appointment. | Chiamo per un appuntamento. | J'appelle pour un rendez-vous. | 我打电话是想预约。 | Wǒ dǎdiànhuà shì xiǎng yùyuē.
Could I move it to Thursday? | Potrei spostarlo a giovedì? | Je pourrais le déplacer à jeudi ? | 可以改到星期四吗？ | Kěyǐ gǎi dào xīngqīsì ma?
The line is bad. | La linea è disturbata. | La ligne est mauvaise. | 信号不好。 | Xìnhào bù hǎo.
Can I leave a message? | Posso lasciare un messaggio? | Je peux laisser un message ? | 我可以留言吗？ | Wǒ kěyǐ liúyán ma?
I'll call back later. | Richiamo più tardi. | Je rappellerai plus tard. | 我晚一点再打。 | Wǒ wǎn yìdiǎn zài dǎ.
# A2 | future | Talk about the future | Tell what you will do next year, and what you hope for. | a former classmate met by chance
Next year I will change jobs. | L'anno prossimo cambierò lavoro. | L'année prochaine, je changerai de travail. | 明年我会换工作。 | Míngnián wǒ huì huàn gōngzuò.
I hope to travel more. | Spero di viaggiare di più. | J'espère voyager plus. | 我希望多去旅行。 | Wǒ xīwàng duō qù lǚxíng.
I haven't decided yet. | Non ho ancora deciso. | Je n'ai pas encore décidé. | 我还没决定。 | Wǒ hái méi juédìng.
If it rains, we'll stay at home. | Se piove, restiamo a casa. | S'il pleut, on restera à la maison. | 如果下雨，我们就待在家里。 | Rúguǒ xiàyǔ, wǒmen jiù dàizài jiāli.
I'm learning the language because I want to live here. | Studio la lingua perché voglio vivere qui. | J'apprends la langue parce que je veux vivre ici. | 我学这个语言，因为我想在这里生活。 | Wǒ xué zhège yǔyán, yīnwèi wǒ xiǎng zài zhèli shēnghuó.
# A2 | directions | Give directions | Explain to a visitor how to get somewhere. | a tourist who is quite lost
Go straight on as far as the bridge. | Vada dritto fino al ponte. | Allez tout droit jusqu'au pont. | 一直走到桥那里。 | Yìzhí zǒu dào qiáo nàli.
Turn left at the traffic lights. | Al semaforo giri a sinistra. | Tournez à gauche au feu. | 在红绿灯那儿左转。 | Zài hónglǜdēng nàr zuǒzhuǎn.
You can't go wrong. | Non può sbagliare. | Vous ne pouvez pas vous tromper. | 你不会走错的。 | Nǐ búhuì zǒu cuò de.
It's better to take the bus. | È meglio prendere l'autobus. | Il vaut mieux prendre le bus. | 最好坐公共汽车。 | Zuìhǎo zuò gōnggòngqìchē.
Get off at the third stop. | Scenda alla terza fermata. | Descendez au troisième arrêt. | 在第三站下车。 | Zài dì sān zhàn xiàchē.
# A2 | favour | Ask a favour | Ask for help with something, and offer something in return. | a helpful but busy neighbour
Could you do me a favour? | Mi faresti un favore? | Tu pourrais me rendre un service ? | 你能帮我一个忙吗？ | Nǐ néng bāng wǒ yí gè máng ma?
Can you help me carry this? | Mi aiuti a portare questo? | Tu peux m'aider à porter ça ? | 你能帮我搬这个吗？ | Nǐ néng bāng wǒ bān zhège ma?
I'll give it back to you tomorrow. | Te lo restituisco domani. | Je te le rends demain. | 我明天还给你。 | Wǒ míngtiān huán gěi nǐ.
Don't worry. | Non ti preoccupare. | Ne t'inquiète pas. | 别担心。 | Bié dānxīn.
You are very kind. | Sei molto gentile. | C'est très gentil de ta part. | 你真好。 | Nǐ zhēn hǎo.
# B1 | story | Tell a good story | Tell about something that went wrong, with a beginning, a surprise and an end. | a friend at dinner who loves stories
I was waiting for the bus when I heard a noise. | Stavo aspettando l'autobus quando ho sentito un rumore. | J'attendais le bus quand j'ai entendu un bruit. | 我正在等公共汽车，突然听到一个声音。 | Wǒ zhèngzài děng gōnggòngqìchē, tūrán tīngdào yí gè shēngyīn.
At first I didn't notice anything. | All'inizio non mi sono accorto di niente. | Au début, je n'ai rien remarqué. | 一开始我什么都没注意到。 | Yìkāishǐ wǒ shénme dōu méi zhùyìdào.
I had forgotten my keys at home. | Avevo dimenticato le chiavi a casa. | J'avais oublié mes clés à la maison. | 我把钥匙忘在家里了。 | Wǒ bǎ yàoshi wàng zài jiāli le.
Luckily someone helped me. | Per fortuna qualcuno mi ha aiutato. | Heureusement, quelqu'un m'a aidé. | 幸好有人帮了我。 | Xìnghǎo yǒurén bāng le wǒ.
In the end we laughed about it. | Alla fine ci abbiamo riso su. | Finalement, on en a ri. | 最后我们都笑了。 | Zuìhòu wǒmen dōu xiào le.
# B1 | opinion | Give your opinion | Say what you think about a change in the neighbourhood, and give two reasons. | a neighbour who sees it differently
In my opinion it's a good idea. | Secondo me è una buona idea. | À mon avis, c'est une bonne idée. | 我觉得这是个好主意。 | Wǒ juéde zhè shì gè hǎo zhǔyi.
I think it's too risky. | Penso che sia troppo rischioso. | Je pense que c'est trop risqué. | 我认为这太冒险了。 | Wǒ rènwéi zhè tài màoxiǎn le.
I agree with you, but only in part. | Sono d'accordo con te, ma solo in parte. | Je suis d'accord avec toi, mais seulement en partie. | 我同意你的看法，但只是部分同意。 | Wǒ tóngyì nǐ de kànfǎ, dàn zhǐshì bùfen tóngyì.
It depends on the situation. | Dipende dalla situazione. | Ça dépend de la situation. | 这要看情况。 | Zhè yào kàn qíngkuàng.
On the one hand it's practical, on the other it's expensive. | Da una parte è pratico, dall'altra è caro. | D'un côté c'est pratique, de l'autre c'est cher. | 一方面很方便，另一方面很贵。 | Yìfāngmiàn hěn fāngbiàn, lìngyìfāngmiàn hěn guì.
# B1 | advice | Give advice | Listen to a problem, and give two pieces of advice. | a friend with trouble at work
In your place I would talk to her. | Al posto tuo parlerei con lei. | À ta place, je lui parlerais. | 如果我是你，我会跟她谈谈。 | Rúguǒ wǒ shì nǐ, wǒ huì gēn tā tántan.
You should take a break. | Dovresti fare una pausa. | Tu devrais faire une pause. | 你应该休息一下。 | Nǐ yīnggāi xiūxi yíxià.
Why don't you ask for help? | Perché non chiedi aiuto? | Pourquoi tu ne demandes pas de l'aide ? | 你为什么不找人帮忙呢？ | Nǐ wèishénme bù zhǎo rén bāngmáng ne?
The most important thing is to stay calm. | La cosa più importante è restare calmi. | Le plus important, c'est de rester calme. | 最重要的是保持冷静。 | Zuì zhòngyào de shì bǎochí lěngjìng.
Let me know how it goes. | Fammi sapere come va. | Dis-moi comment ça se passe. | 告诉我结果怎么样。 | Gàosu wǒ jiéguǒ zěnmeyàng.
# B1 | refund | Get your money back | Return something that broke, and get a refund or a new one. | a shop manager who first says no
I bought it last week and it's already broken. | L'ho comprato la settimana scorsa ed è già rotto. | Je l'ai acheté la semaine dernière et il est déjà cassé. | 我上个星期买的，已经坏了。 | Wǒ shànggè xīngqī mǎi de, yǐjīng huài le.
I would like a refund. | Vorrei un rimborso. | Je voudrais être remboursé. | 我想退款。 | Wǒ xiǎng tuìkuǎn.
I've lost the receipt. | Ho perso lo scontrino. | J'ai perdu le ticket de caisse. | 我把小票弄丢了。 | Wǒ bǎ xiǎopiào nòng diū le.
That's not what I was told. | Non è quello che mi hanno detto. | Ce n'est pas ce qu'on m'a dit. | 他们不是这么跟我说的。 | Tāmen búshì zhème gēn wǒ shuō de.
Could I speak to the manager? | Potrei parlare con il responsabile? | Je pourrais parler au responsable ? | 我可以跟经理谈谈吗？ | Wǒ kěyǐ gēn jīnglǐ tántan ma?
# B1 | interview | Present yourself | Say what you have done, what you are good at, and why you want the job. | the owner of a small company who interviews you
I've been working in this field for five years. | Lavoro in questo settore da cinque anni. | Je travaille dans ce domaine depuis cinq ans. | 我在这个行业工作了五年。 | Wǒ zài zhège hángyè gōngzuò le wǔ nián.
I'm used to working in a team. | Sono abituato a lavorare in squadra. | J'ai l'habitude de travailler en équipe. | 我习惯团队合作。 | Wǒ xíguàn tuánduì hézuò.
I'd like to learn something new. | Mi piacerebbe imparare qualcosa di nuovo. | J'aimerais apprendre quelque chose de nouveau. | 我想学点新的东西。 | Wǒ xiǎng xué diǎn xīn de dōngxi.
What would my tasks be? | Quali sarebbero i miei compiti? | Quelles seraient mes tâches ? | 我的工作内容是什么？ | Wǒ de gōngzuò nèiróng shì shénme?
When could I start? | Quando potrei cominciare? | Quand est-ce que je pourrais commencer ? | 我什么时候可以开始？ | Wǒ shénme shíhou kěyǐ kāishǐ?
# B1 | feelings | Say how you feel | Tell what worries or pleases you, and react to the other's feelings. | an old friend after a long time apart
I'm glad that you're here. | Sono contento che tu sia qui. | Je suis content que tu sois là. | 你在这里，我很高兴。 | Nǐ zài zhèli, wǒ hěn gāoxìng.
I miss my friends. | Mi mancano i miei amici. | Mes amis me manquent. | 我很想念我的朋友。 | Wǒ hěn xiǎngniàn wǒ de péngyou.
It makes me nervous. | Mi rende nervoso. | Ça me rend nerveux. | 这让我很紧张。 | Zhè ràng wǒ hěn jǐnzhāng.
I can imagine. | Me lo immagino. | J'imagine. | 我能想象。 | Wǒ néng xiǎngxiàng.
I'm sorry to hear that. | Mi dispiace sentirlo. | Je suis désolé d'apprendre ça. | 听到这个我很难过。 | Tīngdào zhège wǒ hěn nánguò.
# B1 | explain | Explain how it works | Explain step by step how to do something you know well. | someone who has never done it and asks why
First of all you have to turn it on. | Prima di tutto bisogna accenderlo. | Tout d'abord, il faut l'allumer. | 首先要把它打开。 | Shǒuxiān yào bǎ tā dǎkāi.
It's used to cut paper. | Serve per tagliare la carta. | Ça sert à couper le papier. | 这是用来裁纸的。 | Zhè shì yònglái cái zhǐ de.
Once it's ready, let it cool down. | Quando è pronto, lascialo raffreddare. | Une fois que c'est prêt, laisse-le refroidir. | 做好以后，让它凉一下。 | Zuò hǎo yǐhòu, ràng tā liáng yíxià.
Be careful not to break it. | Stai attento a non romperlo. | Fais attention à ne pas le casser. | 小心别把它弄坏了。 | Xiǎoxīn bié bǎ tā nòng huài le.
Otherwise it doesn't work. | Altrimenti non funziona. | Sinon, ça ne marche pas. | 不然就不行。 | Bùrán jiù bùxíng.
# B1 | misunderstanding | Clear up a misunderstanding | Explain what you really meant, apologize, and make peace. | a friend who feels hurt
That's not what I meant. | Non è quello che volevo dire. | Ce n'est pas ce que je voulais dire. | 我不是那个意思。 | Wǒ búshì nàge yìsi.
I didn't do it on purpose. | Non l'ho fatto apposta. | Je ne l'ai pas fait exprès. | 我不是故意的。 | Wǒ búshì gùyì de.
I should have told you earlier. | Avrei dovuto dirtelo prima. | J'aurais dû te le dire plus tôt. | 我应该早点告诉你。 | Wǒ yīnggāi zǎodiǎn gàosu nǐ.
I thought you already knew. | Pensavo che lo sapessi già. | Je pensais que tu le savais déjà. | 我以为你已经知道了。 | Wǒ yǐwéi nǐ yǐjīng zhīdào le.
It won't happen again. | Non succederà più. | Ça n'arrivera plus. | 以后不会再这样了。 | Yǐhòu búhuì zài zhèyàng le.
# B2 | what-if | Imagine it differently | Say what you would do in another life, and what would have changed. | a philosophical night porter
If I had more time, I would write a book. | Se avessi più tempo, scriverei un libro. | Si j'avais plus de temps, j'écrirais un livre. | 要是我有更多时间，我就会写一本书。 | Yàoshi wǒ yǒu gèngduō shíjiān, wǒ jiù huì xiě yì běn shū.
If I had known, I would have come earlier. | Se l'avessi saputo, sarei venuto prima. | Si j'avais su, je serais venu plus tôt. | 要是我早知道，我就早点来了。 | Yàoshi wǒ zǎo zhīdào, wǒ jiù zǎodiǎn lái le.
I wonder what would have happened. | Mi chiedo che cosa sarebbe successo. | Je me demande ce qui se serait passé. | 我在想，那样会发生什么。 | Wǒ zài xiǎng, nàyàng huì fāshēng shénme.
Even if it were possible, I wouldn't do it. | Anche se fosse possibile, non lo farei. | Même si c'était possible, je ne le ferais pas. | 就算可能，我也不会这样做。 | Jiùsuàn kěnéng, wǒ yě búhuì zhèyàng zuò.
It's not too late to change. | Non è troppo tardi per cambiare. | Il n'est pas trop tard pour changer. | 现在改变还不晚。 | Xiànzài gǎibiàn hái bù wǎn.
# B2 | negotiate | Negotiate | Reach an agreement in which both sides give something up. | a landlord who wants to raise the rent
I understand your point of view, but I can't accept it. | Capisco il suo punto di vista, ma non posso accettarlo. | Je comprends votre point de vue, mais je ne peux pas l'accepter. | 我理解你的观点，但是我不能接受。 | Wǒ lǐjiě nǐ de guāndiǎn, dànshì wǒ bùnéng jiēshòu.
Could we meet halfway? | Potremmo venirci incontro? | On pourrait couper la poire en deux ? | 我们能不能各让一步？ | Wǒmen néng bu néng gè ràng yíbù?
Provided that it's put in writing. | A patto che sia messo per iscritto. | À condition que ce soit mis par écrit. | 前提是要写下来。 | Qiántí shì yào xiě xià lái.
That's my final offer. | È la mia ultima offerta. | C'est ma dernière offre. | 这是我最后的条件。 | Zhè shì wǒ zuìhòu de tiáojiàn.
Let's find a solution that suits everyone. | Troviamo una soluzione che vada bene a tutti. | Trouvons une solution qui convienne à tout le monde. | 我们找一个大家都满意的办法吧。 | Wǒmen zhǎo yí gè dàjiā dōu mǎnyì de bànfǎ ba.
# B2 | persuade | Persuade someone | Win over someone who doubts your plan, and answer two objections. | a sceptical member of the town council
Let me give you an example. | Le faccio un esempio. | Je vais vous donner un exemple. | 我给你举个例子。 | Wǒ gěi nǐ jǔ gè lìzi.
Not only is it cheaper, it's also faster. | Non solo costa meno, ma è anche più veloce. | Non seulement c'est moins cher, mais c'est aussi plus rapide. | 不但更便宜，而且更快。 | Búdàn gèng piányi, érqiě gèng kuài.
I see what you mean, however there is another problem. | Capisco cosa intende, tuttavia c'è un altro problema. | Je vois ce que vous voulez dire, cependant il y a un autre problème. | 我明白你的意思，不过还有一个问题。 | Wǒ míngbai nǐ de yìsi, búguò háiyǒu yí gè wèntí.
Think about how much we would save. | Pensi a quanto risparmieremmo. | Pensez à tout ce qu'on économiserait. | 想想我们能省多少钱。 | Xiǎngxiang wǒmen néng shěng duōshǎo qián.
It would be a shame to miss this opportunity. | Sarebbe un peccato perdere questa occasione. | Ce serait dommage de rater cette occasion. | 错过这个机会就太可惜了。 | Cuòguò zhège jīhuì jiù tài kěxī le.
# B2 | report | Pass on what was said | Report a conversation that you overheard, and what it means. | a journalist from a local paper
He told me that he would come back. | Mi ha detto che sarebbe tornato. | Il m'a dit qu'il reviendrait. | 他告诉我他会回来。 | Tā gàosu wǒ tā huì huílái.
She asked me whether I had seen anything. | Mi ha chiesto se avessi visto qualcosa. | Elle m'a demandé si j'avais vu quelque chose. | 她问我有没有看到什么。 | Tā wèn wǒ yǒu méiyǒu kàndào shénme.
Apparently nobody knew about it. | A quanto pare nessuno ne sapeva niente. | Apparemment, personne n'était au courant. | 看来没有人知道这件事。 | Kànlái méiyǒu rén zhīdào zhè jiàn shì.
As far as I know, it's not true. | Per quanto ne so, non è vero. | À ma connaissance, ce n'est pas vrai. | 据我所知，这不是真的。 | Jùwǒsuǒzhī, zhè búshì zhēnde.
According to him, it was an accident. | Secondo lui è stato un incidente. | D'après lui, c'était un accident. | 据他说，这是个意外。 | Jù tā shuō, zhè shì gè yìwài.
# B2 | bad-news | Break bad news gently | Tell someone that you must cancel, soften it, and offer an alternative. | a friend who has prepared everything for months
I'm afraid I have bad news. | Temo di avere una brutta notizia. | J'ai bien peur d'avoir une mauvaise nouvelle. | 恐怕我有个坏消息。 | Kǒngpà wǒ yǒu gè huài xiāoxi.
I know how much it means to you. | So quanto ci tieni. | Je sais à quel point tu y tiens. | 我知道这对你有多重要。 | Wǒ zhīdào zhè duì nǐ yǒu duō zhòngyào.
I did everything I could. | Ho fatto tutto il possibile. | J'ai fait tout ce que j'ai pu. | 我已经尽力了。 | Wǒ yǐjīng jìnlì le.
Unfortunately it doesn't depend on me. | Purtroppo non dipende da me. | Malheureusement, ça ne dépend pas de moi. | 可惜这不是我能决定的。 | Kěxī zhè búshì wǒ néng juédìng de.
I'll make it up to you. | Mi farò perdonare. | Je me rattraperai. | 我会补偿你的。 | Wǒ huì bǔcháng nǐ de.
# B2 | small-talk | Keep a conversation alive | Change the subject twice, show interest, and leave politely. | a well-dressed guest at an opening who knows nobody
By the way, have you heard the news? | A proposito, hai sentito la notizia? | Au fait, tu as entendu la nouvelle ? | 对了，你听说那个消息了吗？ | Duìle, nǐ tīngshuō nàge xiāoxi le ma?
That reminds me of something. | Questo mi ricorda una cosa. | Ça me rappelle quelque chose. | 这让我想起一件事。 | Zhè ràng wǒ xiǎngqǐ yí jiàn shì.
I didn't expect that at all. | Non me l'aspettavo proprio. | Je ne m'y attendais pas du tout. | 我完全没想到。 | Wǒ wánquán méi xiǎngdào.
What do you mean exactly? | Che cosa intendi esattamente? | Qu'est-ce que tu veux dire exactement ? | 你具体是什么意思？ | Nǐ jùtǐ shì shénme yìsi?
It was a pleasure, but I really have to go. | È stato un piacere, ma devo proprio andare. | C'était un plaisir, mais je dois vraiment y aller. | 很高兴跟你聊天，但是我真的得走了。 | Hěn gāoxìng gēn nǐ liáotiān, dànshì wǒ zhēnde děi zǒu le.
# B2 | defend | Stand your ground | Defend a decision against criticism, without getting angry. | a relative who thinks you made a big mistake
I don't regret anything. | Non mi pento di niente. | Je ne regrette rien. | 我什么都不后悔。 | Wǒ shénme dōu bù hòuhuǐ.
You're exaggerating a little. | Stai esagerando un po'. | Tu exagères un peu. | 你有点夸张了。 | Nǐ yǒu diǎn kuāzhāng le.
It's easy to say that afterwards. | È facile dirlo dopo. | C'est facile à dire après coup. | 事后说当然容易。 | Shìhòu shuō dāngrán róngyì.
I took my time before deciding. | Ci ho pensato bene prima di decidere. | J'ai pris mon temps avant de décider. | 我考虑了很久才决定的。 | Wǒ kǎolǜ le hěn jiǔ cái juédìng de.
Let's agree to disagree. | Restiamo ognuno della propria idea. | Restons chacun sur nos positions. | 我们各自保留意见吧。 | Wǒmen gèzì bǎoliú yìjiàn ba.
# B2 | nuance | Say it with nuance | Discuss how your town is changing, and show both sides without taking the easy one. | a radio host who asks sharp questions
It's not as simple as it seems. | Non è così semplice come sembra. | Ce n'est pas aussi simple que ça en a l'air. | 事情没有看起来那么简单。 | Shìqing méiyǒu kànqǐlái nàme jiǎndān.
The more people come, the higher the prices rise. | Più gente arriva, più i prezzi salgono. | Plus il y a de monde, plus les prix montent. | 来的人越多，价格就越高。 | Lái de rén yuèduō, jiàgé jiù yuè gāo.
It's worth thinking about. | Vale la pena pensarci. | Ça vaut la peine d'y réfléchir. | 这值得考虑。 | Zhè zhídé kǎolǜ.
Whatever happens, something will be lost. | Qualunque cosa succeda, qualcosa andrà perso. | Quoi qu'il arrive, on perdra quelque chose. | 不管发生什么，总会失去一些东西。 | Bùguǎn fāshēng shénme, zǒnghuì shīqù yìxiē dōngxi.
I have mixed feelings about it. | Ho sentimenti contrastanti al riguardo. | J'ai des sentiments partagés à ce sujet. | 我对这件事的感觉很复杂。 | Wǒ duì zhè jiàn shì de gǎnjué hěn fùzá.
`;

function parse(text) {
  const course = [];
  for (const line of text.trim().split("\n")) {
    const parts = line.replace(/^# /, "").split(" | ");
    if (line.startsWith("#")) {
      const [level, name, title, goal, role] = parts;
      course.push({ id: `${level}-${name}`, level, title, goal, role, phrases: { it: [], fr: [], zh: [] } });
      continue;
    }
    const [english, it, fr, zh, pinyin] = parts;
    const { phrases } = course.at(-1);
    phrases.it.push({ english, answer: it });
    phrases.fr.push({ english, answer: fr });
    phrases.zh.push({ english, answer: zh, pinyin });
  }
  return course;
}

/** The main path, in the order in which the lessons unlock. */
export const COURSE = parse(TEXT);

/** The phrases of a lesson for a learner of `id`. `english` holds them in the language that helps, whichever it is. */
export function phrasesIn({ phrases }, id) {
  const help = phrases[helper(id)];
  return help ? phrases[id].map((x, i) => ({ ...x, english: help[i].answer })) : phrases[id];
}

/** The levels that have lessons. */
export const COURSE_LEVELS = [...new Set(COURSE.map((l) => l.level))];

/**
 * Phrases of earlier versions that were wrong, with what replaces them, so that cards made from them
 * are put right as well. The first two said walnuts instead of nuts, and the third the craft of cutting figures.
 */
export const CORRECTED = {
  "Sono allergico alle noci.": { front: "Sono allergico alla frutta a guscio." },
  "Je suis allergique aux noix.": { front: "Je suis allergique aux fruits à coque." },
  "这是用来剪纸的。": { front: "这是用来裁纸的。", pinyin: "Zhè shì yònglái cái zhǐ de." },
  "Je regarde seulement, merci.": { front: "Je regarde juste, merci." },
  "Restons chacun sur notre position.": { front: "Restons chacun sur nos positions." },
};

/** What the learner may be interested in. The names continue a sentence. */
export const TOPICS = {
  food: "Food and cooking",
  travel: "Travel",
  music: "Music",
  films: "Films and series",
  sport: "Sport",
  games: "Games",
  books: "Books",
  technology: "Technology",
  work: "Work",
  nature: "Nature and animals",
  art: "Art and design",
  history: "History",
};
export const MOST_TOPICS = 6;

export const topicText = (topic) => TOPICS[topic].toLowerCase();

// Every topic returns once in each level, and asks for more each time. The language
// model writes the phrases of these lessons.
export const STEPS = {
  A0: ["Name three things that have to do with {0}, and say which one you like.", "a patient stranger who loves {0}"],
  A1: ["Say what you like and what you do when it comes to {0}, and ask the same.", "a new acquaintance who is curious about you and loves {0}"],
  A2: ["Tell about something you experienced that has to do with {0}, and answer two questions about it.", "a fellow traveller who also cares about {0}"],
  B1: ["Explain something about {0} that you know well to someone who does not.", "somebody who knows nothing about {0} and keeps asking why"],
  B2: ["Defend an unpopular opinion about {0} against someone who disagrees.", "an expert on {0} who disagrees with the learner on principle"],
};

export function topicLesson(level, topic) {
  const [goal, role] = STEPS[level].map((text) => text.replace("{0}", topicText(topic)));
  return { id: `${level}-topic-${topic}`, level, topic, title: TOPICS[topic], goal, role };
}

/** What a lesson on a topic says on the screen. The model gets the English. */
const onScreen = (part) => (lesson) => (lesson.topic ? tr(STEPS[lesson.level][part], topicName(lesson.topic)) : tr([lesson.goal, lesson.role][part]));
/** A topic as it stands in a sentence, in the language of the app. */
export const topicName = (topic) => {
  const name = tr(TOPICS[topic]);
  return name.charAt(0).toLowerCase() + name.slice(1);
};
export const goalText = onScreen(0);
export const roleText = onScreen(1);
