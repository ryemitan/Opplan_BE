FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

RUN npm ci

COPY . .

EXPOSE $API_PORT

CMD [ "npm", "run", "start:debug" ]
