-- Carrier chosen by an operator for a CONFIRMED order (honoured when the order is packed),
-- then the carrier actually used once the shipment is submitted.
alter table oms_schema.orders add column carrier_code varchar(40);
