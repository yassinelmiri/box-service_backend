import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }

  getImageByVolume(volume: number): string {
    if (volume < 100) {
      return 'small.png';
    } else if (volume < 200) {
      return 'medium.png';
    } else {
      return 'large.png';
    }
  }
}
