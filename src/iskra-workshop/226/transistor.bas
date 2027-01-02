10 REM ----------- ЗАГОЛОВОК ----------
20 REM ИСКРА 226
30 REM BASIC 02 10.10.84
40 REM ********************************
50 REM * УЧЕБНАЯ ПРОГРАММА ТРАНЗИСТОР *
60 REM *          ЛССТ 1988            *
70 REM ********************************
80 DIM Y(20),D$(20)16,K$1,L(5),X1$1,X2$1,X3$1:A=1:Z=0
90 PRINT HEX(0306):PRINT AT(1,20):PRINT "УЧЕБНАЯ ПРОГРАММА ТРАНЗИСТОР ";'N-P-N'
100 PRINT :PRINT "        ДИАЛОГ С ПРЕПОДАВАТЕЛЕМ"
110 PRINT :PRINT "    П";'ЕРЕД НАЧАЛОМ РАБОТЫ СЛЕДУЕТ ВВЕСТИ КОЛИЧЕСТВО УЧАЩИХСЯ ОТ 1 ДО 20) И ВВЕСТИ ФАМИЛИЮ ПЕРВОГО УЧАЩЕГОСЯ.';"Ф";'АМИЛИЯ ОТВЕЧАЮЩЕГО ВВОДИТСЯ ПЕРЕД ОТВЕТОМ ПО УКАЗАНИЮ ДИСПЛЕЯ.'
120 PRINT "    П";'ОСЛЕ ТОГО,КАК ОТВЕТЯТ ВСЕ УЧАЩИЕСЯ,НА ДИСПЛЕЕ ИЛИ АЦПУ БУДУТ РАСПЕЧАТАНЫ ВСЕФАМИЛИИ И ОЦЕНКИ.':PRINT
130 INPUT "ВВЕДИТЕ КОЛИЧЕСТВО УЧАЩИХСЯ <=20",V
140 PRINT :PRINT "        ПРЕДЛАГАЕМЫЕ ВОПРОСЫ :"
150 PRINT "1. ОТКРЫТЫЙ ИЛИ ЗАКРЫТЫЙ ПЕРЕХОД П2: X1-ОТКРЫТЫЙ , X2-ЗАКРЫТЫЙ ?"
160 PRINT "2. ЧТО БОЛЬШЕ: I";'Э';"[X1] ИЛИ I";'К';"[X3] ?"
170 PRINT "3. ЭЛЕКТРОНЫ ДВИЖУТСЯ: X2-ИЗ ЭМИТТЕРА В БАЗУ , X3-НАОБОРОТ ?"
180 PRINT "4. УКАЖИТЕ ЭМИТТЕР[X1],БАЗУ[X2],КОЛЛЕКТОР[X3],НАЧИНАЯ С ВЕРХНЕЙ ЧАСТИ ТР-РА"
190 PRINT "5. ВВЕДИТЕ ПОЛЯРНОСТЬ НА Б[1 ЗНАК],К[1 ЗНАК],Э[2 ЗНАКА];ЕСЛИ + X3,ЕСЛИ - X2":PRINT
200 PRINT "ВВЕДИТЕ ВРЕМЯ ОТВЕТА НА КАЖДЫЙ ВОПРОС,НАЧИНАЯ С ПЕРВОГО,ЧЕРЕЗ ЗАПЯТУЮ",INPUT L()
210 INPUT "ВВЕДИТЕ КОДЫ ОТВЕТОВ НА ВОПРОСЫ : X1,X2,X3",X1$,X2$,X3$
220 FOR T=1TOV
230 PRINT HEX(0306):PRINT AT(1,20):PRINT "УЧЕБНАЯ ПРОГРАММА ТРАНЗИСТОР ";'N-P-N'
240 PRINT :PRINT "        ДИАЛОГ С УЧАЩИМИСЯ"
250 PRINT "    В";'НИМАТЕЛЬНО ПРОЧИТАВ ВОПРОС,НАЖИМАЙТЕ НУЖНЫЕ ЦИФРОВЫЕ КЛАВИШИ ДЛЯ ОТВЕТА.'
260 PRINT "    Е";'СЛИ ПРИ ОТВЕТЕ ТРЕБУЕТСЯ НАЖАТЬ НЕСКОЛЬКО КЛАВИШ,ТО НАЖИМАЙТЕ ОЧЕРЕДНУЮ КЛАВИШУ ТОЛЬКО ПОСЛЕ ВЫСВЕЧИВАНИЯ НА ДИСПЛЕЕ ПРЕДЫДУЩЕЙ.'
270 PRINT "    В";'ВЕДЕННЫЙ СИМВОЛ ИСПРАВЛЕНИЮ НЕ ПОДЛЕЖИТ.'
280 PRINT "    В";'СЕГО ИМЕЕТСЯ 5 ВОПРОСОВ.';"В";'РЕМЯ ОТВЕТА НА КАЖДЫЙ ВОПРОС УКАЗАНО НА ДИСПЛЕЕ.':PRINT
290 LINPUT "ВВЕДИТЕ ФАМИЛИЮ",D$(T)
300 PRINT HEX(0306):IF A=6THEN1210
310 PRINT AT(1,10):PRINT "БИПОЛЯРНЫЙ П/П ТРАНЗИСТОР N-P-N     ВРЕМЯ ОТВЕТА";L(A);"СЕКУНД"
320 PRINT AT(10,53):PRINT "ВРЕМЯ"
330 PLOT <R,,>,<150,206,>,<40,,D>,<-40,-128,>,<40,,D>,<-40,0,>,<,127,D>,<40,0,>,<,-127,D>,<-40,75,>,<40,,D>,<-40,-23,>,<40,,D>
340 PRINT AT(4,26):PRINT HEX(3D);:PRINT AT(4,27):PRINT HEX(3D)
350 PRINT AT(16,26):PRINT HEX(3D):PRINT AT(16,27):PRINT HEX(3D)
360 PRINT AT(10,23):PRINT HEX(3C)
370 PLOT <-20,77,>,<,12,D>,<0,0,>,<100,,D>,<-100,-142,>,<,-12,D>,<-100,-1,>,<200,,D>,<75,155,>,<80,,D>,<,-30,D>,<-80,,D>,<30,,D>,<-275,-77,>,<73,,D>
380 PRINT AT(10,12):PRINT HEX(24);:PRINT AT(17,12):PRINT HEX(24);:PRINT AT(17,41):PRINT HEX(24);:PRINT AT(3,41):PRINT HEX(24)
390 PRINT AT(10,30):PRINT HEX(50);:PRINT AT(6,30):PRINT HEX(4E);:PRINT AT(14,30):PRINT HEX(4E)
400 PRINT AT(9,30):PRINT HEX(F032);:PRINT AT(11,30):PRINT HEX(F031)
410 ON AGOTO1030,1120,910,420,730
420 PRINT AT(9,22):PRINT HEX(3F);:PRINT AT(5,22):PRINT HEX(3F);:PRINT AT(15,22):PRINT HEX(3F)
430 PRINT AT(20,5):PRINT "УКАЖИТЕ ЭМИТТЕР[";X1$;"],БАЗУ[";X2$;"],КОЛЛЕКТОР";X3$;"],НАЧИНАЯ С ВЕРХНЕЙ ЧАСТИ ТР-РА"
440 C=0:H=0:B=0:D=0:K$=" "
450 FOR F=L(A)TO0STEP-1
460 KEYIN K$,470,460:GOTO 540
470 C=C+1:PRINT AT(4,55+C):PRINT STR(K$,1,1)
480 IF K$=X3$THEN490:GOTO 500
490 H=H+1:GOTO 550
500 IF K$=X2$THEN510:GOTO 520
510 B=H:GOTO 550
520 IF K$=X1$THEN530:GOTO 540
530 D=B
540 GOSUB ' 2
550 IF C=3THEN570
560 NEXT F
570 IF H+B+D=3THEN580:GOSUB 700:GOTO 720
580 GOSUB 690:PRINT AT(9,22):PRINT HEX(E2);:PRINT AT(5,22):PRINT HEX(EB);:PRINT AT(15,22):PRINT HEX(FC):GOSUB ' 1:GOTO 720
590 DEFFN ' 1
600 PRINT AT(1,10,60):PRINT AT(1,20):LINPUT "ДЛЯ ПРОДОЛЖЕНИЯ НАЖМИ CR/LF",-W$
610 PRINT /10,HEX(0D):PRINT /05,HEX(0306)
620 KEYIN X$,630,620:GOTO 630
630 RETURN
640 DEFFN ' 2
650 IF INT(F/2)<>F/2THEN670
660 PRINT AT(5,55,3):PRINT AT(5,56+C):PRINT "-"
670 SELECT P6:PRINT AT(10,60):PRINT F:SELECT P:PRINT AT(5,55,5)
680 RETURN
690 PRINT HEX(07):PLOT <0,115,>,<3,,C>,<,,"ПРАВИЛЬНО">:Z=Z+1:GOTO 710
700 PRINT HEX(07):PLOT <0,116,>,<3,,C>,<,,"ОШИБКА">:GOSUB ' 1
710 RETURN
720 A=A+1:GOTO 300
730 PRINT AT(3,42):PRINT HEX(3F);:PRINT AT(17,42):PRINT HEX(3F);:PRINT AT(17,11):PRINT HEX(3F);:PRINT AT(10,11):PRINT HEX(3F)
740 PRINT AT(20,5):PRINT "ВВЕДИТЕ ПОЛЯРНОСТЬ НА Б[1 ЗНАК],К[1 ЗНАК],Э[2 ЗНАКА];ЕСЛИ + ";X3$;",ЕСЛИ - ";X2$
750 C=0:H=0:B=10000:K$=" "
760 FOR F=L(A)TO0STEP-1
770 KEYIN K$,780,770:GOTO 830
780 C=C+1:PRINT AT(4,55+C):PRINT K$:B=B/10
790 IF K$=X3$THEN800:GOTO 810
800 CONVERT K$TOK:D=B*K:H=H+D
810 IF K$=X2$THEN820:GOTO 830
820 CONVERT K$TOK:D=B*K:H=H+D
830 GOSUB ' 2
840 IF C=4THEN860
850 NEXT F
860 CONVERT X3$TOX3:CONVERT X2$TOX2:L=X3*1100+X2*11:IF H<>LTHEN890:GOSUB 690
870 PRINT AT(13,12):PRINT HEX(55C2DC):PRINT AT(10,41):PRINT HEX(55CBDC)
880 PRINT AT(3,42):PRINT HEX(2B);:PRINT AT(17,42):PRINT HEX(2D);:PRINT AT(17,11):PRINT HEX(2D);:PRINT AT(10,11):PRINT HEX(2B):GOSUB ' 1:GOTO 900
890 GOSUB 700
900 A=A+1:GOTO 300
910 PRINT AT(20,5):PRINT "ЭЛЕКТРОНЫ ДВИЖУТСЯ";X2$;"-ИЗ ЭМИТТЕРА В БАЗУ, ";X3$;"-НАОБОРОТ ?"
920 K$=" ":C=1:FOR F=L(A)TO0STEP-1
930 KEYIN K$,940,930:GOTO 960
940 PRINT AT(4,57):PRINT K$
950 IF K$=X2$THEN980:GOSUB 700:GOTO 1020
960 GOSUB ' 2
970 NEXT F:GOSUB 700:GOTO 1020
980 GOSUB 690:PRINT AT(10,23):PRINT HEX(5E)
990 FOR S=1TO20:FOR I=1TO5:PRINT AT(16-I,27):PRINT HEX(4F):PRINT AT(16-I,27,1):NEXT I
1000 FOR I=1TO4:PRINT AT(10,28-I):PRINT HEX(6F):PRINT AT(10,28-I,1):NEXT I
1010 FOR I=1TO6:PRINT AT(11-I,27):PRINT HEX(6F):PRINT AT(11-I,27,1):NEXT I:NEXT S:GOSUB ' 1
1020 A=A+1:GOTO 300
1030 PRINT AT(20,5):PRINT "ОТКРЫТЫЙ ИЛИ ЗАКРЫТЫЙ ПЕРЕХОД П2:";X1$;"-ОТКРЫТЫЙ ,";X2$;"-ЗАКРЫТЫЙ ?"
1040 K$=" ":C=1:FOR F=L(A)TO0STEP-1
1050 KEYIN K$,1060,1050:GOTO 1080
1060 PRINT AT(4,57):PRINT K$
1070 IF K$=X2$THEN1100:GOSUB 700:GOTO 1110
1080 GOSUB ' 2
1090 NEXT F:GOSUB 700:GOTO 1110
1100 PLOT <7,10,>,<40,,D>,<-47,-10,>:GOSUB 690:GOSUB ' 1
1110 A=A+1:GOTO 300
1120 PRINT AT(20,5):PRINT "ЧТО БОЛЬШЕ: I";'Э';"[";X1$;"] ИЛИ I";'К';"[";X3$;"] ?"
1130 K$=" ":C=1:FOR F=L(A)TO0STEP-1
1140 KEYIN K$,1150,1140:GOTO 1170
1150 PRINT AT(4,57):PRINT K$
1160 IF K$=X1$THEN1190:GOSUB 700:GOTO 1200
1170 GOSUB ' 2
1180 NEXT F:GOSUB 700:GOTO 1200
1190 GOSUB 690:PRINT AT(15,50):PRINT HEX(49DC3D49C22B49CB203D3E2049DC3E49CB):GOSUB ' 1
1200 A=A+1:GOTO 300
1210 PRINT HEX(07):PLOT <50,100,>,<20,,S>,<5,,C>,<,,"СВОБОДЕН!">
1220 PLOT <200,70,>,<2,,C>,<,,"ПРАВИЛЬНЫХ ОТВЕТОВ=">:PRINT AT(7,55):PRINT Z
1230 PRINT AT(20,32):LINPUT "НАЖМИ CR/LF",-W$:PRINT HEX(0306):PRINT /10,HEX(0D)
1240 Y(T)=Z:A=1:Z=0
1250 NEXT T:PRINT AT(1,10):INPUT "ВЫВОД ОЦЕНОК НА ДИСПЛЕЙ(1) ИЛИ АЦПУ(0)",W:IF W>0THEN1260:SELECT PRINT@C
1260 FOR T=1TOV:IF Y(T)>1THEN1270:Y(T)=2
1270 PRINT D$(T);Y(T):NEXT T:SELECT PRINT@5
