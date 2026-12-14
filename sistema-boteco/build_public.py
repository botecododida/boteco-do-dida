# Gera cardapio-publico.html (página estática do cardápio público) a partir do template + cardápio.
# Uso: python3 build_public.py public.template.html menu_all.json cardapio-publico.html [rascunho]
import json, sys
tpl, menu, out = sys.argv[1:4]
rascunho = 'true' if len(sys.argv) > 4 and sys.argv[4] == 'rascunho' else 'false'
items = [dict(id=i, nome=d['nome'], cat=d['cat'], preco=d['preco'], destino=d['destino'], desc=d.get('desc', ''), ordem=d['ordem'], ativo=d.get('ativo', True)) for i, d in json.load(open(menu, encoding='utf8'))]
s = open(tpl, encoding='utf8').read().replace('__RASCUNHO__', rascunho).replace('__MENU__', json.dumps(items, ensure_ascii=False))
open(out, 'w', encoding='utf8').write(s)
