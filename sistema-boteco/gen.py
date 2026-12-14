import json, re, unicodedata
def slug(s):
    s=unicodedata.normalize('NFD',s.lower()); s=''.join(c for c in s if unicodedata.category(c)!='Mn')
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
M=[]  # (cat, nome, preco, destino, desc)
def add(cat,items,dest='bar',desc=''):
    for n,p in items: M.append((cat,n,p,dest,desc))
add('Espetos',[('Espeto de carne',12),('Espeto de coração',12),('Espeto de frango',12),('Espeto de linguiça',12),('Espeto de pão de alho',8),('Espeto de queijo coalho',13)],'cozinha')
add('Porções',[('Salame grande',45),('Salame médio',25),('Batata cheddar e bacon',45),('Batata com cheddar',35),('Batata frita',30),('Calabresa acebolada',35),('Frango a passarinho',45)],'cozinha')
add('Porções',[('Meio a meio: batata cheddar e bacon + frango a passarinho',50),('Meio a meio: batata cheddar e bacon + calabresa acebolada',40),('Meio a meio: batata frita + frango a passarinho',50),('Meio a meio: batata frita + calabresa acebolada',40),('Meio a meio: batata com cheddar + frango a passarinho',50),('Meio a meio: calabresa acebolada + frango a passarinho',50),('Meio a meio: calabresa acebolada + batata com cheddar',35)],'cozinha','Porção meio a meio.')
add('Cervejas',[('Amstel 600 ml',15),('Original 600 ml',17),('Heineken 600 ml',20),('Spaten 600 ml',19),('Draft 600 ml',18)])
add('Cervejas',[('Balde Amstel (4)',58),('Balde Original (4)',66),('Balde Heineken (4)',78),('Balde Spaten (4)',74)],'bar','Balde com 4 cervejas de 600 ml.')
add('Cervejas',[('Amstel lata',6.5),('Original lata',7),('Heineken lata',8)])
add('Cervejas',[('Balde com 10 Amstel lata',60),('Balde com 10 Original lata',65),('Balde com 10 Heineken lata',80)],'bar','Balde com 10 latas.')
add('Cervejas',[('Corona long neck',15),('Corona Zero long neck',15),('Heineken long neck',15),('Heineken Zero long neck',15),('Heineken Ultra long neck',16),('Império Ultra long neck',16),('Skol Beats long neck',15),('Skol Beats Red long neck',15),('Smirnoff Ice long neck',15)])
add('Cervejas',[('Balde com 10 Heineken long neck',145),('Balde com 10 Corona long neck',145)],'bar','Balde com 10 long necks.')
add('Caipirinhas',[('Caipirinha de pinga',28),('Caipirinha de saquê',30),('Caipirinha de vodka Absolut',40),('Caipirinha de vodka Smirnoff',35),('Caipirinha de vinho',35),('Espanhola',35),('Caipirinha Busca Brisa',35),('Caipirinha sem álcool',28)])
add('Gin e vodka',[('Combo Beefeater',280),('Combo Tanqueray',315),('Taça Beefeater',35),('Taça Beefeater Morango',35),('Taça Tanqueray',40),("Taça Gordon's",35)])
add('Gin e vodka',[('Combo Absolut',250,'4 Red Bull + 4 gelos.')]and[('Combo Absolut',250)],'bar','4 Red Bull + 4 gelos.')
add('Gin e vodka',[('Copão de vodka Smirnoff',30)],'bar','Gelo, água e Red Bull.')
add('Drinks e doses',[('Aperol',45),('Campari',25),('Dreher',6),('Dreher com limão e mel',10),('Dreher com cacau',10),('Jack',30),('Kariri com mel e limão',15),('São Francisco',6),('Tequila',25),('Velho Barreiro',6),('Vodka Smirnoff (dose)',12)])
add('Licores',[('Licor 43 (dose)',25),('Ballena (dose)',25),('Ballena (garrafa)',300),('Don Luiz (dose)',20),('Don Luiz (garrafa)',150),('Dom Tappáro Chocolate',25)])
add('Vinhos',[('Vinho seco (garrafa)',60),('Vinho seco (taça)',25),('Vinho suave (garrafa)',60),('Vinho suave (taça)',25)])
add('Whisky',[('Combo Whisky Cavalo Branco',200),('Combo Whisky Chivas 12 anos',360),("Combo Whisky Jack Daniel's",350),('Combo Whisky Red Label',300),('Combo Whisky Passport Apple',180),('Combo Whisky Old Parr',380)],'bar','Combo de garrafa.')
add('Whisky',[('Copão Black & White',45),('Copão Cavalo Branco',35),("Copão Jack Daniel's",60),('Copão Red Label',40),('Copão Chivas 12 anos',75),('Copão Malibu',35),('Copão Busca Brisa',30)],'bar','Copão.')
add('Whisky',[("Mini combo Jack Daniel's Mel",230),("Mini combo Jack Daniel's",230),('Mini combo Old Parr',250),('Mini combo Cavalo',130),('Mini combo Red Label',180)],'bar','Acompanha 2 Red Bull + 2 gelos de coco.')
ESS='Essências: melancia, Fresh 66, menta, uva, chiclete, banana, limão, morango com laranja, chocomenta frutti e melão. A quebra de componentes do narguilé acarretará cobrança de R$ 60,00.'
M.append(('Narguilé','Narguilé sessão (1 sessão)',30,'bar',ESS))
M.append(('Narguilé','Narguilé mix (até 2 essências)',35,'bar',ESS))
add('Não alcoólicos',[('Água',5),('Água com gás',6),('Água tônica',7),('Água tônica zero',8),('Gelo de sabor',5),('H2O',8),('H2O Limone',8),('Red Bull (sabores)',15),('Schweppes Citrus',8.5),('Coca-Cola KS',7),('Coca-Cola KS Zero',7)])
M.append(('Não alcoólicos','Refrigerante',8,'bar','Coca-Cola, Guaraná e Pepsi, normal ou zero.'))
M.append(('Não alcoólicos','Suco Del Valle',8,'bar','Uva, maracujá, pêssego ou manga.'))
docs=[];seen=set();ordem={}
for cat,n,p,d,desc in M:
    i='m-'+slug(n)
    if i in seen: i=i+'-'+slug(cat)
    assert i not in seen,i; seen.add(i)
    ordem[cat]=ordem.get(cat,0)+1
    docs.append((i,{'nome':n,'cat':cat,'preco':p,'destino':d,'desc':desc,'ordem':ordem[cat],'ativo':True,'ficha':[]}))
json.dump(docs,open('menu_all.json','w'),ensure_ascii=False)
print(len(docs))
import os
os.makedirs('d',exist_ok=True)
W=[]
for i,(id_,d) in enumerate(docs):
    fp=f'/home/claude/menu2/d/{i:03d}.json'; json.dump(d,open(fp,'w'),ensure_ascii=False)
    W.append({'op':'set','collection':'menu','doc_id':id_,'file_path':fp})
for k in range(0,len(W),50): json.dump(W[k:k+50],open(f'sets{k//50+1}.json','w'),ensure_ascii=False,separators=(',',':'))
# deletes
ids=[]
for f in (1,2,3):
    for w in json.load(open(f'/home/claude/seed/writes{f}.json')):
        if w['collection']!='config': ids.append({'op':'delete','collection':w['collection'],'doc_id':w['doc_id'],'if_version':1})
clash=[w for w in W if any(x['collection']=='menu' and x['doc_id']==w['doc_id'] for x in ids)]
print('clash',clash)
for k in range(0,len(ids),50): json.dump(ids[k:k+50],open(f'dels{k//50+1}.json','w'),separators=(',',':'))
print(len(W),len(ids))
