# Stage 1: Build production bundle
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Serve static files with Nginx
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html/ticketing

RUN printf '%s\n' \
  'server {' \
  '    listen 5173;' \
  '    server_name _;' \
  '' \
  '    gzip on;' \
  '    gzip_types text/plain text/css application/javascript application/json image/svg+xml;' \
  '    gzip_min_length 256;' \
  '' \
  '    root /usr/share/nginx/html;' \
  '' \
  '    location /ticketing/assets/ {' \
  '        expires 1y;' \
  '        add_header Cache-Control "public, immutable";' \
  '    }' \
  '' \
  '    location /ticketing {' \
  '        try_files $uri $uri/ /ticketing/index.html;' \
  '    }' \
  '' \
  '    location = / {' \
  '        return 302 /ticketing/;' \
  '    }' \
  '}' > /etc/nginx/conf.d/default.conf

EXPOSE 5173

CMD ["nginx", "-g", "daemon off;"]