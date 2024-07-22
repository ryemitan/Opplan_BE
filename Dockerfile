FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

RUN npm ci

COPY . .
RUN pwd && ls -l && cat config.develop.json
EXPOSE 8443 

CMD [ "npm", "run", "start" ]
#CMD [ "nest", "start", "--watch" ]