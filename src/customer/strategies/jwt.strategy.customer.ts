import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { CustomerService } from 'src/customer/customer.service';

@Injectable()
export class JwtStrategyCustomer extends PassportStrategy(
  Strategy,
  'jwt-customer',
) {
  constructor(private customerService: CustomerService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET,
    });
  }

  async validate(payload: any) {
    const customer = await this.customerService.validateUser(payload);
    if (!customer) {
      throw new UnauthorizedException();
    }
    return customer;
  }
}
