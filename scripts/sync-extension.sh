#!/bin/sh
# 把网站前端同步进扩展目录（新标签页与网站同一套 UI）
set -e
cd "$(dirname "$0")/.."
cp public/css/app.css extension/css/app.css
cp public/js/shared.js extension/js/shared.js
cp public/js/home.js extension/js/home.js
cp public/favicon.png extension/icon.png
sed -e 's|/css/app.css|css/app.css|' \
    -e 's|/js/shared.js|js/shared.js|' \
    -e 's|/js/home.js|js/home.js|' \
    -e 's|<script src="js/shared.js|<script src="config.js"></script><script src="js/shared.js|' \
    -e 's|<a class="icon-btn" id="adminBtn" href="/admin/"|<a class="icon-btn" id="adminBtnExt" href="#"|' \
    -e 's|<a class="setup-banner-link" id="setupBannerLink" href="/admin/"|<a class="setup-banner-link" id="setupBannerLink" href="#"|' \
    public/index.html > extension/newtab.html
echo "extension synced"
