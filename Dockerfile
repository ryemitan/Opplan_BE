FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

COPY . .

RUN npm ci

RUN ls -l 

RUN npm run build

RUN npm run migrate:up

EXPOSE 8443 

CMD [ "npm", "run", "start" ]