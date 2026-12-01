import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { UpdateTicketDto } from './dto/update-ticket.dto';
import { CreateTicketMessageDto } from './dto/create-ticket-message.dto';
import { ListTicketsQueryDto } from './dto/list-tickets-query.dto';
import { TicketResponse } from './ticket.mapper';

/**
 * Controlador de tickets y mensajes (/api/tickets).
 * Nota de seguridad: el backend aún no cuenta con autenticación ni autorización;
 * estos endpoints están orientados a desarrollo local hasta integrar guards de identidad.
 */
@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  findAll(@Query() query: ListTicketsQueryDto): Promise<TicketResponse[]> {
    return this.ticketsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<TicketResponse> {
    return this.ticketsService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateTicketDto): Promise<TicketResponse> {
    return this.ticketsService.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
  ): Promise<TicketResponse> {
    return this.ticketsService.update(id, dto);
  }

  @Post(':id/messages')
  addMessage(
    @Param('id') id: string,
    @Body() dto: CreateTicketMessageDto,
  ): Promise<TicketResponse> {
    return this.ticketsService.addMessage(id, dto);
  }
}
