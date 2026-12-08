import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:flutter_riverpod/misc.dart';

/// Where a notification leads, and the lists that screen reads from. What it
/// is about may be newer than what is on the phone, so those load again.
typedef NotificationDestination = ({String path, List<ProviderOrFamily> lists});

/// Null when it names nothing, or this kind of account has no screen for it in
/// the app.
NotificationDestination? notificationDestination(
  NotificationDto notification,
  Role role,
) {
  final id = notification.targetId;
  if (id == null) return null;
  return switch (notification.target) {
    NotificationDtoTarget.requestReceived => (
      path: '/received/$id',
      lists: [receivedSupplyRequestsProvider, receivedOfferRequestsProvider],
    ),
    NotificationDtoTarget.myRequest => (
      path: '/requests/$id',
      lists: [mySupplyRequestsProvider, myOfferRequestsProvider],
    ),
    NotificationDtoTarget.order => (
      path: '/orders/$id',
      lists: [ordersProvider],
    ),
    NotificationDtoTarget.demand when role == Role.buyer => (
      path: '/demands/$id',
      lists: [demandsProvider, demandSuppliesProvider],
    ),
    NotificationDtoTarget.offer => (
      path: '/offers/$id',
      lists: [myOffersProvider],
    ),
    NotificationDtoTarget.crop when role == Role.supplier => (
      path: '/produce/$id',
      lists: [producePlansProvider],
    ),
    NotificationDtoTarget.stockLot => (
      path: '/stocks/$id',
      lists: [lotsProvider],
    ),
    NotificationDtoTarget.incoming => (
      path: '/incoming/$id',
      lists: [incomingProvider, deliveriesProvider],
    ),
    _ => null,
  };
}
