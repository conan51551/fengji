FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html app.js style.css /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
COPY ocr/ /usr/share/nginx/html/ocr/
COPY monitor/ /usr/share/nginx/html/monitor/
EXPOSE 80
