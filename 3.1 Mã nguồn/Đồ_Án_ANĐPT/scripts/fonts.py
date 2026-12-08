"""Vendor Google Fonts to avoid runtime font/network dependencies."""
import pathlib, urllib.request, re
url='https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Lora:wght@600;700&display=swap'
css=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})).read().decode()
for index,link in enumerate(dict.fromkeys(re.findall(r'url\((https[^)]+)\)',css))):
    data=urllib.request.urlopen(link).read()
    name=f'font-{index}.woff2' if '.woff2' in link else f'font-{index}.ttf'
    for app in ['user-web','admin-web']:
        dest=pathlib.Path('apps')/app/'public'/'fonts';dest.mkdir(exist_ok=True)
        (dest/name).write_bytes(data)
    css=css.replace(link,'/fonts/'+name)
pathlib.Path('packages/ui/fonts.css').write_text(css,encoding='utf-8')
print('Fonts downloaded for both portals.')
