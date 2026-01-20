import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import * as bodyParser from 'body-parser';
import { json } from 'express';
// import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use('/payments/webhook', bodyParser.raw({ type: 'application/json' }));
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: 'Content-Type, Accept, Authorization',
    credentials: true,
  });

  // Setup Swagger
  const config = new DocumentBuilder()
    .setTitle('Self Stock API')
    .setDescription('The Self Stock API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strips properties not defined in the DTO
      forbidNonWhitelisted: true, // Throws an error if extra properties are provided
      transform: true, // Automatically transforms payloads to match DTO types
    }),
  );

  app.use(
    json({
      verify: (req: any, res, buffer) => {
        if (req.headers['stripe-signature']) {
          req.rawBody = buffer;
        }
      },
    }),
  );
  // app.use(urlencoded({ extended: true }));

  await app.listen(3200);
}
bootstrap();
