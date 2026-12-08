import 'package:agrisync/core/api/generated/agri_sync_api.dart';

/// Whether there is still something to do about an order.
bool isOpenOrder(SellerOrder order) =>
    order.status == SellerOrderStatus.inProgress ||
    order.status == SellerOrderStatus.ready;

/// Whether the one who ordered no longer wants it: they cancelled or removed
/// their side. The server then refuses to deliver or source it.
bool isUnwanted(SellerOrder order) =>
    order.buyerPieceStatus?.toJson() == 'CANCELLED' ||
    // A market order has the buyer's supply, or is part of a seller's order.
    order.source == SellerOrderSource.market &&
        order.buyerPieceStatus == null &&
        (order.buyerSupplyStatus == null ||
            order.buyerSupplyStatus == SellerOrderBuyerSupplyStatus.cancelled);
