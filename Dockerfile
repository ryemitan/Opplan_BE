FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

COPY ./config.local.json ./

RUN npm install -g @nestjs/cli

RUN npm ci

COPY . .

EXPOSE 8443 

CMD [ "npm", "run", "start:debug" ]
