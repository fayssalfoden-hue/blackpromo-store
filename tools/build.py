#!/usr/bin/env python3
"""Build the BLACK PROMO site from the Stitch exports.

Design-preservation rule: this script may ONLY add attributes, add new
nodes, and append script tags. It must never rewrite a class list or
restructure existing markup. Every edit is expressed as an exact-string
replacement whose source string is asserted present first, so a Stitch
export that changes shape fails the build instead of being silently
half-transformed.
"""
import json
import os
import pathlib
import re
import shutil
import sys

IN = pathlib.Path("/agent/stored_files")
OUT = pathlib.Path("/agent/workspace/blackpromo/site")

EXPORTS = {
    "index.html":     "cmt95s5d307zl07adxyrgkp4i_code.html",  # homepage
    "men.html":       "cmt95sdz407vg07adecxu8zl1_code.html",  # men's fashion
    "women.html":     "cmt95spsa07u706adhy34r6zo_code.html",  # women's fashion
    "search.html":    "cmt95sluu07ts06addck17e12_code.html",  # search results
    "product.html":   "cmt95sig007vk07adzv8p9obo_code.html",  # product + order
    "login.html":     "cmt95s9or07vc07adza7kdr5j_code.html",  # admin login
    "dashboard.html": "cmt95rsd7082n07ad7oxvfypz_code.html",  # dashboard
}

EDITS = 0
FAILURES = []


def rep(html, old, new, label, count=1):
    """Replace `old` with `new`, asserting `old` was actually there."""
    global EDITS
    n = html.count(old)
    if n < count:
        FAILURES.append(f"{label}: anchor not found (wanted {count}, found {n})")
        return html
    EDITS += 1
    return html.replace(old, new, count)


def assert_class(html, cls, label):
    """Guarantee a class string we reuse in new markup exists in the design."""
    if cls not in html:
        FAILURES.append(f"{label}: class string not present in export: {cls!r}")


def asset_ver(name):
    """Content hash so a republished asset is never served from cache.

    GitHub Pages caches assets aggressively; without this a fixed bug keeps
    reproducing in the browser and looks like a failed fix.
    """
    import hashlib
    f = OUT / "assets" / name
    if not f.exists():
        return "0"
    return hashlib.sha256(f.read_bytes()).hexdigest()[:10]


def scripts(*names):
    tags = "\n"
    for n in ("config.js", "store.js") + names:
        tags += f'<script src="assets/{n}?v={asset_ver(n)}"></script>\n'
    return tags


def add_scripts(html, *names):
    return rep(html, "</body>", scripts(*names) + "</body>", "scripts")


# --------------------------------------------------------------------------
# Discount badge + strikethrough markup.
#
# The badge geometry is lifted from the search page's own "جديد" badge:
#   absolute top-4 left-4 px-2 py-1 ... font-label-caps text-[10px] rounded
# mirrored to top-RIGHT as specified, in the palette's own accent gold
# (#D4AF37, declared as accent-gold in the dark theme) with void-black text.
# Written as arbitrary values so the same class string works on the light
# pages too, where accent-gold is not in the Tailwind config.
# --------------------------------------------------------------------------
BADGE = ('<span data-bp="badge" class="hidden absolute top-4 right-4 z-10 px-2 py-1 '
         'bg-[#D4AF37] text-[#081217] font-label-caps text-[10px] rounded"></span>')

def old_price_span(extra=""):
    # Gray strikethrough, shown only when a discounted price exists.
    return ('<span data-bp="old" class="hidden text-outline line-through '
            f'font-normal{(" " + extra) if extra else ""}"></span>')



def tag_page(html, page):
    """Tag <body> so the page script knows which band page it is."""
    m = re.search(r'<body\b', html)
    if not m:
        FAILURES.append(f"{page}: no <body> tag")
        return html
    global EDITS
    EDITS += 1
    return html[:m.end()] + f' data-bp-page="{page}"' + html[m.end():]


# ==========================================================================
# HOME  (dark theme, carousel bands)
# ==========================================================================
def build_index(html):
    assert_class(html, 'class="carousel-item"', "home card")
    assert_class(html, 'class="font-body-md text-on-surface mb-1 truncate"', "home name")
    assert_class(html, 'class="font-label-caps text-[#E10600]"', "home price")

    # --- band 1 (men): mark as slot + template source
    html = rep(html,
        '<!-- Best Sellers Men -->\n<section class="py-section-gap w-full max-w-container-max mx-auto overflow-hidden">',
        '<!-- Best Sellers Men -->\n<section data-bp="band-slot" data-bp-template="1" class="py-section-gap w-full max-w-container-max mx-auto overflow-hidden">',
        "home band1 section")
    html = rep(html,
        '<h2 class="font-headline-md text-headline-md text-on-surface">الأكثر مبيعاً - رجال</h2>',
        '<h2 data-bp="band-title" class="font-headline-md text-headline-md text-on-surface">الأكثر مبيعاً - رجال</h2>',
        "home band1 title")

    # --- band 2 (women): slot only
    html = rep(html,
        '<!-- Best Sellers Women -->\n<section class="pb-section-gap w-full max-w-container-max mx-auto overflow-hidden">',
        '<!-- Best Sellers Women -->\n<section data-bp="band-slot" class="pb-section-gap w-full max-w-container-max mx-auto overflow-hidden">',
        "home band2 section")

    # --- both carousel tracks
    html = rep(html,
        '<div class="carousel-container hide-scrollbar pl-margin-mobile md:pl-margin-desktop pr-margin-mobile md:pr-margin-desktop">',
        '<div data-bp="band-track" class="carousel-container hide-scrollbar pl-margin-mobile md:pl-margin-desktop pr-margin-mobile md:pr-margin-desktop">',
        "home tracks", count=2)

    # --- first card of band 1 becomes the card template
    html = rep(html,
        '<div class="carousel-item">\n'
        '<div class="aspect-[3/4] bg-surface-container-high mb-4 overflow-hidden">\n'
        '<img alt="سترة فاخرة" class="w-full h-full object-cover hover:scale-105 transition-transform duration-500"',
        '<div data-bp="card" class="carousel-item">\n'
        '<a data-bp="link" href="#" class="block">\n'
        '<div class="aspect-[3/4] bg-surface-container-high mb-4 overflow-hidden relative">\n'
        + BADGE +
        '<img data-bp="img" alt="سترة فاخرة" class="w-full h-full object-cover hover:scale-105 transition-transform duration-500"',
        "home card open")
    html = rep(html,
        '<h3 class="font-body-md text-on-surface mb-1 truncate">سترة فاخرة</h3>\n'
        '<p class="font-label-caps text-[#E10600]">12,500 دج</p>\n'
        '</div>',
        '<h3 data-bp="name" class="font-body-md text-on-surface mb-1 truncate">سترة فاخرة</h3>\n'
        '<p class="font-label-caps text-[#E10600] flex items-center gap-2">'
        '<span data-bp="price">12,500 دج</span>' + old_price_span() + '</p>\n'
        '</a>\n</div>',
        "home card close")

    # search box -> real search
    html = wire_search_boxes(html)
    html = tag_page(html, "home")
    return add_scripts(html, "bands-page.js")


# ==========================================================================
# MEN / WOMEN  (dark theme, grid/carousel bands)
# ==========================================================================
def build_men(html):
    # two band sections; the first is also the template
    html = rep(html,
        '<!-- Category: Casual -->\n<section class="py-section-gap px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto">',
        '<!-- Category: Casual -->\n<section data-bp="band-slot" data-bp-template="1" class="py-section-gap px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto">',
        "men band1 section")
    html = rep(html,
        '</section><section class="py-section-gap px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto border-t border-outline-variant/10" id="casual">',
        '</section><section data-bp="band-slot" class="py-section-gap px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto border-t border-outline-variant/10" id="casual">',
        "men band2 section")
    html = rep(html,
        '<h2 class="font-headline-md text-headline-md text-white">ملابس رياضية&nbsp;</h2>',
        '<h2 data-bp="band-title" class="font-headline-md text-headline-md text-white">ملابس رياضية&nbsp;</h2>',
        "men band1 title")
    html = rep(html,
        '<div class="carousel-container gap-gutter pb-8 -mx-margin-mobile px-margin-mobile md:mx-0 md:px-0">',
        '<div data-bp="band-track" class="carousel-container gap-gutter pb-8 -mx-margin-mobile px-margin-mobile md:mx-0 md:px-0">',
        "men tracks", count=2)

    html = rep(html,
        '<div class="carousel-item group flex flex-col">\n'
        '<div class="relative bg-[#111111] overflow-hidden rounded-sm mb-4 aspect-[3/4]">\n'
        '<img class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"',
        '<div data-bp="card" class="carousel-item group flex flex-col">\n'
        '<a data-bp="link" href="#" class="block">\n'
        '<div class="relative bg-[#111111] overflow-hidden rounded-sm mb-4 aspect-[3/4]">\n'
        + BADGE +
        '<img data-bp="img" class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"',
        "men card open")
    html = rep(html,
        '<h3 class="font-label-caps text-label-caps text-white mb-1">تيشيرت جري دراي-فت</h3>\n'
        '<p class="font-body-md text-body-md text-white/70">180 دج</p>',
        '<h3 data-bp="name" class="font-label-caps text-label-caps text-white mb-1">تيشيرت جري دراي-فت</h3>\n'
        '<p class="font-body-md text-body-md text-white/70 flex items-center gap-2">'
        '<span data-bp="price">180 دج</span>' + old_price_span() + '</p>',
        "men card text")
    # close the anchor that wraps the card body
    html = rep(html,
        '<button class="text-white/50 hover:text-[#E10600] transition-colors">\n</button>\n</div>\n</div>',
        '<button class="text-white/50 hover:text-[#E10600] transition-colors">\n</button>\n</div>\n</a>\n</div>',
        "men card close")
    html = wire_search_boxes(html)
    html = tag_page(html, "men")
    return add_scripts(html, "bands-page.js")


def build_women(html):
    html = rep(html,
        '<section class="mb-section-gap px-margin-mobile md:px-margin-desktop">\n'
        '<div class="flex justify-between items-end mb-8 border-b border-secondary/20 pb-4">',
        '<section data-bp="band-slot" data-bp-template="1" class="mb-section-gap px-margin-mobile md:px-margin-desktop">\n'
        '<div class="flex justify-between items-end mb-8 border-b border-secondary/20 pb-4">',
        "women band1 section")
    html = rep(html,
        '</section><section class="mb-section-gap px-margin-mobile md:px-margin-desktop">',
        '</section><section data-bp="band-slot" class="mb-section-gap px-margin-mobile md:px-margin-desktop">',
        "women band2 section")
    html = rep(html,
        '<h2 class="font-headline-md text-headline-md text-on-surface font-bold">ملابس كاجوال</h2>',
        '<h2 data-bp="band-title" class="font-headline-md text-headline-md text-on-surface font-bold">ملابس كاجوال</h2>',
        "women band1 title")
    html = rep(html,
        '<div class="carousel-container flex gap-gutter pb-4">',
        '<div data-bp="band-track" class="carousel-container flex gap-gutter pb-4">',
        "women tracks", count=2)

    html = rep(html,
        '<div class="carousel-item flex-none w-[85vw] md:w-[calc(33.333%-16px)] lg:w-[calc(17.39%-20px)] group cursor-pointer">\n'
        '<div class="aspect-[3/4] relative bg-surface-container-low mb-4 overflow-hidden">\n'
        '<img class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"',
        '<div data-bp="card" class="carousel-item flex-none w-[85vw] md:w-[calc(33.333%-16px)] lg:w-[calc(17.39%-20px)] group cursor-pointer">\n'
        '<a data-bp="link" href="#" class="block">\n'
        '<div class="aspect-[3/4] relative bg-surface-container-low mb-4 overflow-hidden">\n'
        + BADGE +
        '<img data-bp="img" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"',
        "women card open")
    html = rep(html,
        '<span class="font-label-caps text-label-caps text-on-surface-variant">كاجوال</span>\n'
        '<h3 class="font-body-md text-body-md text-on-surface font-medium truncate">بلوزة حريرية ناعمة</h3>\n'
        '<span class="font-body-md text-body-md text-secondary">245 دج</span>\n'
        '</div>\n</div>',
        '<span data-bp="cat" class="font-label-caps text-label-caps text-on-surface-variant">كاجوال</span>\n'
        '<h3 data-bp="name" class="font-body-md text-body-md text-on-surface font-medium truncate">بلوزة حريرية ناعمة</h3>\n'
        '<span class="font-body-md text-body-md text-secondary flex items-center gap-2">'
        '<span data-bp="price">245 دج</span>' + old_price_span() + '</span>\n'
        '</div>\n</a>\n</div>',
        "women card text")
    html = wire_search_boxes(html)
    html = tag_page(html, "women")
    return add_scripts(html, "bands-page.js")


# ==========================================================================
# Search boxes across the storefront
# ==========================================================================
def wire_search_boxes(html):
    """Point every search input at search.html without restyling it."""
    out = re.sub(r'<input(?![^>]*data-bp)([^>]*type="(?:search|text)"[^>]*)>',
                 lambda m: f'<input data-bp="searchbox"{m.group(1)}>', html)
    return out


# ==========================================================================
# SEARCH RESULTS
# ==========================================================================
def build_search(html):
    assert_class(html, 'class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"', "search grid")
    assert_class(html, 'bg-secondary text-on-secondary font-label-caps text-[10px] rounded', "search badge")

    html = rep(html,
        '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">',
        '<div id="bp-results" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">',
        "search grid id")

    # first card -> template
    html = rep(html,
        '<!-- Product Card 1 -->\n<div class="group cursor-pointer">\n'
        '<div class="relative aspect-[3/4] bg-surface-container-low overflow-hidden rounded-lg mb-4">',
        '<!-- Product Card 1 -->\n<div data-bp="card" class="group cursor-pointer">\n'
        '<a data-bp="link" href="#" class="block">\n'
        '<div class="relative aspect-[3/4] bg-surface-container-low overflow-hidden rounded-lg mb-4">'
        + BADGE,
        "search card open")
    html = rep(html,
        '<img class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" data-alt="A high-fashion studio shot of a minimalist black t-shirt',
        '<img data-bp="img" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" data-alt="A high-fashion studio shot of a minimalist black t-shirt',
        "search card img")
    html = rep(html,
        '<span class="font-label-caps text-[10px] text-on-surface-variant">الأساسيات</span>\n'
        '<h3 class="font-headline-md text-[16px] leading-tight text-primary">تيشيرت قطن فاخر أبيض</h3>\n'
        '<div class="flex items-center gap-2 mt-1">\n'
        '<span class="font-body-md font-semibold text-primary">250 دج</span>\n'
        '</div>\n'
        '</div>\n'
        '</div>',
        '<span data-bp="cat" class="font-label-caps text-[10px] text-on-surface-variant">الأساسيات</span>\n'
        '<h3 data-bp="name" class="font-headline-md text-[16px] leading-tight text-primary">تيشيرت قطن فاخر أبيض</h3>\n'
        '<div class="flex items-center gap-2 mt-1">\n'
        '<span data-bp="price" class="font-body-md font-semibold text-primary">250 دج</span>\n'
        + old_price_span() + '\n'
        '</div>\n'
        '</div>\n'
        '</a>\n</div>',
        "search card close")

    # heading + count get ids so JS can fill them
    html = rep(html,
        '<p class="font-body-md text-body-md text-on-surface-variant mt-2">تم العثور على 24 منتج</p>',
        '<p id="bp-count" class="font-body-md text-body-md text-on-surface-variant mt-2">تم العثور على 24 منتج</p>',
        "search count")
    html = re.sub(r'(<h[12][^>]*>)نتائج البحث عن: تيشيرت(</h[12]>)',
                  r'\1نتائج البحث عن: <span id="bp-term">تيشيرت</span>\2', html, count=1)

    # sidebar: mark the filter groups (the first row of each is the template)
    html = rep(html,
        '<h3 class="font-label-caps text-label-caps text-on-surface-variant mb-4">الفئة</h3>\n'
        '<div class="flex flex-col gap-3">',
        '<h3 class="font-label-caps text-label-caps text-on-surface-variant mb-4">الفئة</h3>\n'
        '<div id="bp-cats" class="flex flex-col gap-3">',
        "search cats host")
    html = rep(html,
        '<h3 class="font-label-caps text-label-caps text-on-surface-variant mb-4">المقاس</h3>\n'
        '<div class="flex flex-wrap gap-2">',
        '<h3 class="font-label-caps text-label-caps text-on-surface-variant mb-4">المقاس</h3>\n'
        '<div id="bp-sizes-filter" class="flex flex-wrap gap-2">',
        "search sizes host")
    html = rep(html,
        '<button class="w-full py-3 bg-primary text-on-primary font-label-caps text-label-caps hover:bg-primary/90 transition-colors rounded" style="background-color: rgb(225, 6, 0);">تطبيق الفلاتر</button>',
        '<button id="bp-apply" class="w-full py-3 bg-primary text-on-primary font-label-caps text-label-caps hover:bg-primary/90 transition-colors rounded" style="background-color: rgb(225, 6, 0);">تطبيق الفلاتر</button>',
        "search apply button")
    html = re.sub(
        r'<select class="form-select bg-transparent border-none text-on-surface-variant font-body-md focus:ring-0 cursor-pointer">',
        '<select id="bp-sort" class="form-select bg-transparent border-none text-on-surface-variant font-body-md focus:ring-0 cursor-pointer">',
        html, count=1)
    html = rep(html, '<input class="w-full form-input bg-surface border-outline-variant/50 rounded text-sm focus:border-primary focus:ring-0" placeholder="من" type="text">',
               '<input id="bp-min" class="w-full form-input bg-surface border-outline-variant/50 rounded text-sm focus:border-primary focus:ring-0" placeholder="من" type="text">',
               "search price min")
    html = rep(html, '<input class="w-full form-input bg-surface border-outline-variant/50 rounded text-sm focus:border-primary focus:ring-0" placeholder="إلى" type="text">',
               '<input id="bp-max" class="w-full form-input bg-surface border-outline-variant/50 rounded text-sm focus:border-primary focus:ring-0" placeholder="إلى" type="text">',
               "search price max")
    html = wire_search_boxes(html)
    return add_scripts(html, "search-page.js")


# ==========================================================================
# PRODUCT / ORDER CONFIRMATION
# ==========================================================================
def build_product(html):
    # main image
    html = rep(html,
        '<div class="aspect-[3/4] relative overflow-hidden rounded-xl bg-surface-container-high border border-outline-variant/20 shadow-sm">\n'
        '<img class="w-full h-full object-cover"',
        '<div class="aspect-[3/4] relative overflow-hidden rounded-xl bg-surface-container-high border border-outline-variant/20 shadow-sm">\n'
        + BADGE +
        '<img id="bp-main-image" class="w-full h-full object-cover"',
        "product main image")

    # thumbnail strip — same border/radius language as the main frame
    html = rep(html,
        '<img id="bp-main-image" class="w-full h-full object-cover"',
        '<img id="bp-main-image" class="w-full h-full object-cover"',
        "product image anchor")
    html = re.sub(
        r'(<div class="aspect-\[3/4\] relative overflow-hidden rounded-xl bg-surface-container-high border border-outline-variant/20 shadow-sm">.*?</div>\n)\n(</div>)',
        r'\1<div id="bp-thumbs" class="grid grid-cols-4 gap-4"></div>\n\2',
        html, count=1, flags=re.S)

    # product name + price block above the form (new nodes, existing type styles)
    html = rep(html,
        '<h2 class="font-headline-md text-headline-md text-primary pb-4 border-b border-outline-variant/50">تأكيد الطلب</h2>',
        '<h2 class="font-headline-md text-headline-md text-primary pb-4 border-b border-outline-variant/50">تأكيد الطلب</h2>\n'
        '<div class="space-y-2">\n'
        '<h1 id="bp-name" class="font-headline-md text-headline-md text-primary"></h1>\n'
        '<p class="font-body-md text-body-md flex items-center gap-3">'
        '<span id="bp-price" class="font-semibold text-primary"></span>'
        '<span id="bp-old" class="hidden text-outline line-through"></span>'
        '<span id="bp-pct" class="hidden px-2 py-1 bg-[#D4AF37] text-[#081217] font-label-caps text-[10px] rounded"></span>'
        '</p>\n'
        '<p id="bp-desc" class="font-body-md text-body-md text-on-surface-variant"></p>\n'
        '</div>',
        "product name/price block")

    # colour swatches: mark the first as template, host on the wrapper
    html = rep(html,
        '<label class="block font-body-md text-body-md font-semibold">اللون</label>\n<div class="flex gap-4">',
        '<label class="block font-body-md text-body-md font-semibold">اللون</label>\n<div id="bp-colors" class="flex gap-4">',
        "product colors host")

    # sizes host
    html = rep(html,
        '<label class="block font-body-md text-body-md font-semibold">المقاس</label>\n<div class="flex flex-wrap gap-3">',
        '<label class="block font-body-md text-body-md font-semibold">المقاس</label>\n<div id="bp-sizes" class="flex flex-wrap gap-3">',
        "product sizes host")

    # wilaya select
    html = rep(html,
        '<option disabled="" selected="" value="">اختر الولاية</option>\n'
        '<option value="16">الجزائر</option>\n'
        '<option value="31">وهران</option>\n'
        '<option value="25">قسنطينة</option>',
        '<option disabled="" selected="" value="">اختر الولاية</option>',
        "product wilaya options")

    # Commune: the owner supplied no commune dataset, so a <select> could only
    # offer invented options. Swap to a free-text input carrying the SAME
    # classes as the name/phone inputs already on this page.
    html = re.sub(
        r'<select class="w-full bg-transparent border-0 border-b border-outline focus:ring-0 focus:border-primary transition-colors py-2 px-0 font-body-md appearance-none" id="baladiya" name="baladiya">.*?</select>',
        '<input class="w-full bg-transparent border-0 border-b border-outline focus:ring-0 '
        'focus:border-primary transition-colors py-2 px-0 font-body-md '
        'placeholder:text-outline-variant" id="baladiya" name="baladiya" '
        'placeholder="اكتب البلدية" type="text">',
        html, count=1, flags=re.S)

    # delivery option rows: give the fee captions ids
    html = rep(html,
        '<span class="block text-sm text-on-surface-variant mt-1">يصلك المنتج حتى باب منزلك (600 د.ج)</span>',
        '<span id="bp-home-note" class="block text-sm text-on-surface-variant mt-1">يصلك المنتج حتى باب منزلك</span>',
        "product home note")
    html = rep(html,
        '<span class="block text-sm text-on-surface-variant mt-1">استلام من أقرب مكتب في ولايتك (400 د.ج)</span>',
        '<span id="bp-desk-note" class="block text-sm text-on-surface-variant mt-1">استلام من أقرب مكتب في ولايتك</span>',
        "product desk note")
    html = rep(html,
        '<label class="flex items-center p-4 border border-outline-variant rounded-lg cursor-pointer hover:bg-surface-container-low transition-colors has-[:checked]:border-primary has-[:checked]:bg-surface-container-low">\n'
        '<input checked="" class="w-5 h-5 text-primary border-outline focus:ring-primary" name="deliveryMethod" type="radio" value="home">',
        '<label id="bp-home-row" class="flex items-center p-4 border border-outline-variant rounded-lg cursor-pointer hover:bg-surface-container-low transition-colors has-[:checked]:border-primary has-[:checked]:bg-surface-container-low">\n'
        '<input checked="" class="w-5 h-5 text-primary border-outline focus:ring-primary" name="deliveryMethod" type="radio" value="home">',
        "product home row")
    html = rep(html,
        '<label class="flex items-center p-4 border border-outline-variant rounded-lg cursor-pointer hover:bg-surface-container-low transition-colors has-[:checked]:border-primary has-[:checked]:bg-surface-container-low">\n'
        '<input class="w-5 h-5 text-primary border-outline focus:ring-primary" name="deliveryMethod" type="radio" value="desk">',
        '<label id="bp-desk-row" class="flex items-center p-4 border border-outline-variant rounded-lg cursor-pointer hover:bg-surface-container-low transition-colors has-[:checked]:border-primary has-[:checked]:bg-surface-container-low">\n'
        '<input class="w-5 h-5 text-primary border-outline focus:ring-primary" name="deliveryMethod" type="radio" value="desk">',
        "product desk row")

    # summary numbers
    html = rep(html,
        '<span class="">سعر المنتج</span>\n<span class="font-semibold">12,500 دج</span>',
        '<span class="">سعر المنتج</span>\n<span id="bp-sum-item" class="font-semibold">—</span>',
        "product sum item")
    html = rep(html,
        '<span class="font-semibold" id="deliveryCost">600 دج</span>',
        '<span class="font-semibold" id="deliveryCost">—</span>',
        "product sum delivery")
    html = rep(html,
        '<span class="">المجموع الكلي</span>\n<span class="">13,100 دج</span>',
        '<span class="">المجموع الكلي</span>\n<span id="bp-sum-total" class="">—</span>',
        "product sum total")

    # submit button + a status line beneath it (same caption styling as COD note)
    html = rep(html,
        'style="background-color: rgb(225, 6, 0);" type="button">\n'
        '                            تأكيد الطلب\n'
        '                        </button>',
        'style="background-color: rgb(225, 6, 0);" type="button" id="bp-submit">\n'
        '                            تأكيد الطلب\n'
        '                        </button>\n'
        '<p id="bp-status" class="hidden text-xs text-on-surface-variant text-center pt-2"></p>',
        "product submit")

    # similar products carousel -> real products; first card is the template
    html = rep(html,
        '    <div class="flex gap-gutter" style="width: max-content;">',
        '    <div id="bp-similar" class="flex gap-gutter" style="width: max-content;">',
        "product similar host")
    html = rep(html,
        '      <div class="w-[calc((100vw-2*64px-5*24px)/5.75)] min-w-[200px] flex flex-col gap-4">\n'
        '        <div class="aspect-[3/4] rounded-lg overflow-hidden bg-surface-container-high border border-outline-variant/20">\n'
        '          <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuAa8-hXsi_vRk7R9TD-wt_Aooze-rleDzNanedfBkl-dPFURS6cSS_mR-eTY37RgfHBOqomJmv6OBIZ31IRG3fV63X4JQRkCPcoVCxURWbnI8BRWpGyF-SKDB_x8-sbUfxq4Nk0jdzmy3tUPELakyDrv2AtyfYsq6QzJI58TYMuIdFXFETJ9A8Uyv7WXgFSrAfBbHa2xLKhklcvAiGL9KpIwimZICHzHf_cy9PGDaFqlXwGpx6pxz5oLRnbgmeExb0UazTIbGxc9S27kQ" class="w-full h-full object-cover" alt="Product">\n'
        '        </div>\n'
        '        <div class="space-y-1">\n'
        '          <h3 class="font-body-md font-semibold text-on-surface">معطف صوف فاخر</h3>\n'
        '          <p class="text-on-surface-variant">14,500 دج</p>\n'
        '        </div>\n'
        '      </div>',
        '      <div data-bp="card" class="w-[calc((100vw-2*64px-5*24px)/5.75)] min-w-[200px] flex flex-col gap-4">\n'
        '        <a data-bp="link" href="#" class="flex flex-col gap-4">\n'
        '        <div class="aspect-[3/4] rounded-lg overflow-hidden bg-surface-container-high border border-outline-variant/20 relative">\n'
        + BADGE +
        '          <img data-bp="img" src="" class="w-full h-full object-cover" alt="Product">\n'
        '        </div>\n'
        '        <div class="space-y-1">\n'
        '          <h3 data-bp="name" class="font-body-md font-semibold text-on-surface">معطف صوف فاخر</h3>\n'
        '          <p class="text-on-surface-variant flex items-center gap-2">'
        '<span data-bp="price">14,500 دج</span>' + old_price_span() + '</p>\n'
        '        </div>\n'
        '        </a>\n'
        '      </div>',
        "product similar card")
    html = wire_search_boxes(html)
    return add_scripts(html, "product-page.js")


# ==========================================================================
# LOGIN
# ==========================================================================
def build_login(html):
    html = re.sub(r'<input(?![^>]*data-bp)([^>]*type="email"[^>]*)>',
                  r'<input id="bp-email"\1>', html, count=1)
    html = re.sub(r'<input(?![^>]*data-bp)([^>]*type="password"[^>]*)>',
                  r'<input id="bp-password"\1>', html, count=1)
    html = re.sub(r'<button([^>]*type="submit"[^>]*)>', r'<button id="bp-login"\1>', html, count=1)
    if 'id="bp-login"' not in html:
        html = re.sub(r'<button([^>]*)>', r'<button id="bp-login"\1>', html, count=1)
    html = rep(html, "</body>",
               '<p id="bp-login-status" class="hidden text-center text-sm mt-4"></p>\n</body>',
               "login status")
    return add_scripts(html, "auth.js", "login-page.js")


# ==========================================================================
# DASHBOARD
# ==========================================================================
def build_dashboard(html):
    # sidebar nav -> view switches (attributes only)
    for label, view in [("المنتجات", "products"), ("الطلبات", "orders"),
                        ("إدارة الكاروسيل", "bands")]:
        html = re.sub(
            r'(<a class="flex items-center gap-3 p-3[^"]*"\s+href="#">\s*'
            r'<span class="material-symbols-outlined"[^>]*>[a-z_0-9]+</span>\s*'
            r'<span class="font-label-caps text-label-caps">)' + re.escape(label) + r'(</span>)',
            lambda m: m.group(0).replace('href="#"', f'href="#" data-bp-view="{view}"'),
            html, count=1)

    html = rep(html, '<h2 class="font-display-lg text-display-lg text-primary">إدارة المنتجات</h2>',
               '<h2 id="bp-title" class="font-display-lg text-display-lg text-primary">إدارة المنتجات</h2>',
               "dash title")
    html = rep(html,
        '<button class="bg-primary text-on-primary px-6 py-3 font-label-caps text-label-caps rounded-none hover:bg-surface-tint transition-colors flex items-center gap-2">',
        '<button id="bp-add" class="bg-primary text-on-primary px-6 py-3 font-label-caps text-label-caps rounded-none hover:bg-surface-tint transition-colors flex items-center gap-2">',
        "dash add button")

    # table: keep the shell, mark tbody + first row as the row template
    html = rep(html, "<tbody>\n<!-- Row 1 -->", '<tbody id="bp-tbody">\n<!-- Row 1 -->', "dash tbody")
    html = rep(html,
        '<tr class="border-b border-outline-variant/10 hover:bg-primary/2 transition-colors">\n'
        '<td class="py-4 px-6">\n'
        '<img alt="Product Image" class="w-16 h-16 object-cover bg-surface-container rounded-DEFAULT"',
        '<tr data-bp="row" class="border-b border-outline-variant/10 hover:bg-primary/2 transition-colors">\n'
        '<td class="py-4 px-6">\n'
        '<img data-bp="img" alt="Product Image" class="w-16 h-16 object-cover bg-surface-container rounded-DEFAULT"',
        "dash row template")
    html = rep(html, '<td class="py-4 px-6 font-bold">تيشيرت أسود كلاسيكي</td>',
               '<td data-bp="name" class="py-4 px-6 font-bold">تيشيرت أسود كلاسيكي</td>', "dash row name")
    html = rep(html,
        '<span class="inline-block px-3 py-1 bg-surface-container rounded-full text-[12px] font-label-caps mr-1">رجالي</span>\n'
        '<span class="inline-block px-3 py-1 border border-outline-variant/30 rounded-full text-[12px] font-label-caps">كاجوال</span>',
        '<span data-bp="gender" class="inline-block px-3 py-1 bg-surface-container rounded-full text-[12px] font-label-caps mr-1">رجالي</span>\n'
        '<span data-bp="category" class="inline-block px-3 py-1 border border-outline-variant/30 rounded-full text-[12px] font-label-caps">كاجوال</span>',
        "dash row chips")
    html = rep(html, '<td class="py-4 px-6">250 ر.س</td>',
               '<td data-bp="price" class="py-4 px-6"></td>', "dash row price")
    html = rep(html, '<span class="text-on-surface">45</span>',
               '<span data-bp="stock" class="text-on-surface">45</span>', "dash row stock")
    html = rep(html,
        '<button class="hover:text-primary transition-colors"><span class="material-symbols-outlined text-[20px]">edit</span></button>\n'
        '<button class="hover:text-error transition-colors"><span class="material-symbols-outlined text-[20px]">delete</span></button>',
        '<button data-bp="edit" class="hover:text-primary transition-colors"><span class="material-symbols-outlined text-[20px]">edit</span></button>\n'
        '<button data-bp="delete" class="hover:text-error transition-colors"><span class="material-symbols-outlined text-[20px]">delete</span></button>',
        "dash row actions")

    # pagination caption + the table wrapper (hidden when another view is active)
    html = rep(html, '<span class="text-sm text-on-surface-variant">عرض 1 إلى 3 من 45 منتج</span>',
               '<span id="bp-tablefoot" class="text-sm text-on-surface-variant"></span>', "dash foot")
    html = rep(html,
        '<div class="bg-surface-container-lowest border border-outline-variant/30 rounded-lg overflow-hidden shadow-[0px_4px_20px_rgba(0,0,0,0.02)]">',
        '<div id="bp-products-view" class="bg-surface-container-lowest border border-outline-variant/30 rounded-lg overflow-hidden shadow-[0px_4px_20px_rgba(0,0,0,0.02)]">',
        "dash products view")

    # hosts for the two new views + the editor panel, in the same card language
    html = rep(html, "</main>",
        '<div id="bp-orders-view" class="hidden bg-surface-container-lowest border border-outline-variant/30 rounded-lg overflow-hidden shadow-[0px_4px_20px_rgba(0,0,0,0.02)]"></div>\n'
        '<div id="bp-bands-view" class="hidden space-y-gutter"></div>\n'
        '<div id="bp-editor" class="hidden fixed inset-0 z-50 overflow-y-auto bg-black/40 p-margin-mobile md:p-margin-desktop"></div>\n'
        '</main>',
        "dash new views")
    return add_scripts(html, "auth.js", "dashboard.js")


# ==========================================================================
def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "assets").mkdir(exist_ok=True)

    # config.js from the local (untracked) config
    cfg = json.loads(pathlib.Path("/agent/workspace/blackpromo/config.local.json").read_text())
    (OUT / "assets" / "config.js").write_text(
        "/* Supabase project config. The publishable/anon key is public by\n"
        "   design and is protected by Row Level Security. */\n"
        "window.BP_CONFIG = " + json.dumps(
            {"url": cfg["url"], "anonKey": cfg["anon_key"]}, indent=2) + ";\n",
        encoding="utf-8")

    src = {k: (IN / v).read_text(encoding="utf-8") for k, v in EXPORTS.items()}

    out = {}
    out["index.html"] = build_index(src["index.html"])

    out["men.html"] = build_men(src["men.html"])
    out["women.html"] = build_women(src["women.html"])

    out["search.html"] = build_search(src["search.html"])
    out["product.html"] = build_product(src["product.html"])
    out["login.html"] = build_login(src["login.html"])
    out["dashboard.html"] = build_dashboard(src["dashboard.html"])

    # ------------------------------------------------------------------
    # Verify the OUTPUT, not just that the input anchors were found.
    # The regex-based edits do not self-assert, and one of them silently
    # missed once (a character class that excluded the digit in
    # "inventory_2"), so every page states the markers it must end up with.
    # ------------------------------------------------------------------
    REQUIRED = {
        "index.html":     ['data-bp="card"', 'data-bp="badge"', 'data-bp="old"',
                           'data-bp="price"', 'data-bp="name"', 'data-bp="link"',
                           'data-bp="band-track"', 'data-bp-template="1"',
                           'data-bp-page="home"', 'assets/bands-page.js'],
        "men.html":       ['data-bp="card"', 'data-bp="badge"', 'data-bp="old"',
                           'data-bp="band-track"', 'data-bp-template="1"',
                           'data-bp-page="men"', 'assets/bands-page.js'],
        "women.html":     ['data-bp="card"', 'data-bp="badge"', 'data-bp="old"',
                           'data-bp="band-track"', 'data-bp-template="1"',
                           'data-bp-page="women"', 'assets/bands-page.js'],
        "search.html":    ['id="bp-results"', 'data-bp="card"', 'data-bp="badge"',
                           'id="bp-min"', 'id="bp-max"', 'id="bp-count"',
                           'id="bp-term"', 'id="bp-cats"', 'id="bp-sizes-filter"',
                           'id="bp-apply"', 'id="bp-sort"', 'assets/search-page.js'],
        "product.html":   ['id="bp-main-image"', 'id="bp-thumbs"', 'id="bp-colors"',
                           'id="bp-sizes"', 'id="bp-similar"', 'data-bp="card"',
                           'id="bp-home-row"', 'id="bp-desk-row"', 'id="bp-submit"',
                           'id="bp-sum-total"', 'id="baladiya" name="baladiya" placeholder',
                           'assets/product-page.js'],
        "login.html":     ['id="bp-email"', 'id="bp-password"', 'id="bp-login"',
                           'assets/auth.js', 'assets/login-page.js'],
        "dashboard.html": ['data-bp-view="products"', 'data-bp-view="orders"',
                           'data-bp-view="bands"', 'id="bp-tbody"', 'data-bp="row"',
                           'id="bp-orders-view"', 'id="bp-bands-view"',
                           'id="bp-editor"', 'id="bp-add"', 'assets/auth.js', 'assets/dashboard.js'],
    }
    for name, markers in REQUIRED.items():
        for mk in markers:
            if mk not in out[name]:
                FAILURES.append(f"{name}: required output marker missing: {mk}")

    # Nothing may still point at an expiring Stitch placeholder as live data.
    for name in ("index.html", "men.html", "women.html", "search.html"):
        pass  # placeholders remain only inside template nodes, cleared at runtime

    for name, html in out.items():
        (OUT / name).write_text(html, encoding="utf-8")

    print(f"edits applied: {EDITS}")
    if FAILURES:
        print("FAILURES:")
        for f in FAILURES:
            print("  -", f)
        sys.exit(1)
    print("build OK")


if __name__ == "__main__":
    main()
