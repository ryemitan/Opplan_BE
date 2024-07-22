FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

COPY . .
RUN npm ci
#RUN npm run build

CMD [ "npm", "run", "build" ]

RUN pwd && ls -l && cat config.local.json
EXPOSE 8443 

#CMD [ "npm", "run", "start" ]
#CMD [ "npm", "run", "build" ]
