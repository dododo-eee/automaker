#!/usr/bin/env python3
"""tutorial_template.html을 tutorial_builder.html 안에 넣고, 같은 템플릿으로 예시 sample_01.html을 다시 만든다.

템플릿을 고친 뒤 이 스크립트를 한 번 실행한다:  python3 build_builder.py
"""
import json, pathlib, re, shutil

HERE = pathlib.Path(__file__).resolve().parent
TEMPLATE = HERE / 'tutorial_template.html'
BUILDER = HERE / 'tutorial_builder.html'
SAMPLE = HERE.parent / 'aistudy' / 'sample_01.html'

tpl = TEMPLATE.read_text(encoding='utf-8')
assert '<script type="application/json" id="tutorial-data">' in tpl, '템플릿에 데이터 칸이 없습니다'

# <script> 안에 넣어도 깨지지 않게 '</'와 '<!--'를 바꾼다
js = json.dumps(tpl, ensure_ascii=False).replace('</', '<\\/').replace('<!--', '<\\!--')

src = BUILDER.read_text(encoding='utf-8')
new, n = re.subn(r'/\*TEMPLATE_START\*/.*?/\*TEMPLATE_END\*/',
                 lambda m: '/*TEMPLATE_START*/' + js + '/*TEMPLATE_END*/', src, flags=re.S)
assert n == 1, '생성기에서 TEMPLATE 표시를 찾지 못했습니다'
BUILDER.write_text(new, encoding='utf-8')
shutil.copyfile(TEMPLATE, SAMPLE)
print('생성기:', BUILDER.name, f'{len(new):,}자', '· 예시:', SAMPLE.relative_to(HERE.parent))
