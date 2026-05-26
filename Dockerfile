FROM node:20-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_WEBENGINE
ARG VITE_WEBENGINE_PROTO
ARG VITE_PVL_PROXY_HOST
ARG VITE_PVL_PROXY_PATH
ENV VITE_WEBENGINE=$VITE_WEBENGINE \
    VITE_WEBENGINE_PROTO=$VITE_WEBENGINE_PROTO \
    VITE_PVL_PROXY_HOST=$VITE_PVL_PROXY_HOST \
    VITE_PVL_PROXY_PATH=$VITE_PVL_PROXY_PATH
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]