import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Every place a signed-in person can go from the tabs or from More.
///
/// A destination has one path for every role. Whether it is a tab or a row
/// under More depends on the role: see `docs/product-scope.md`.
enum Destination {
  home(Icons.home_outlined, Icons.home),
  market(Icons.store_outlined, Icons.store),
  produce(Icons.eco_outlined, Icons.eco),
  demands(Icons.assignment_outlined, Icons.assignment),
  orders(Icons.receipt_outlined, Icons.receipt),
  stocks(Icons.inventory_2_outlined, Icons.inventory_2),
  more(Icons.menu),
  received(Icons.inbox_outlined),
  requests(Icons.outbox_outlined),
  offers(Icons.sell_outlined),
  notificationSettings(Icons.notifications_outlined),
  locations(Icons.place_outlined),
  profile(Icons.person_outlined);

  const Destination(this.icon, [this.selectedIcon]);

  /// Shown in the bottom navigation and beside its row under More.
  final IconData icon;

  /// The filled form of [icon], for the tab that is open. Null if it has none.
  final IconData? selectedIcon;

  String get path =>
      this == notificationSettings ? '/notifications/settings' : '/$name';

  String label(AppLocalizations l10n) => switch (this) {
    home => l10n.navHome,
    market => l10n.navMarket,
    produce => l10n.navProduce,
    demands => l10n.navDemands,
    orders => l10n.navOrders,
    stocks => l10n.navStocks,
    more => l10n.navMore,
    received => l10n.navReceived,
    requests => l10n.navRequests,
    offers => l10n.navOffers,
    notificationSettings => l10n.notificationSettingsTitle,
    locations => l10n.navLocations,
    profile => l10n.navProfile,
  };
}

/// What one role sees.
class RoleMenu {
  const RoleMenu({required this.tabs, required this.more});

  /// The bottom navigation, left to right.
  final List<Destination> tabs;

  /// The rows under More.
  final List<Destination> more;

  /// Null for roles that use the web portal only: admins, and any role this
  /// version of the app doesn't know.
  static RoleMenu? of(Role? role) => switch (role) {
    Role.supplier => const RoleMenu(
      tabs: [
        Destination.home,
        Destination.market,
        Destination.produce,
        Destination.orders,
        Destination.more,
      ],
      more: [
        Destination.received,
        Destination.requests,
        Destination.offers,
        Destination.stocks,
        Destination.notificationSettings,
        Destination.locations,
        Destination.profile,
      ],
    ),
    Role.seller => const RoleMenu(
      tabs: [
        Destination.home,
        Destination.market,
        Destination.orders,
        Destination.stocks,
        Destination.more,
      ],
      more: [
        Destination.received,
        Destination.requests,
        Destination.offers,
        Destination.notificationSettings,
        Destination.locations,
        Destination.profile,
      ],
    ),
    Role.buyer => const RoleMenu(
      tabs: [
        Destination.home,
        Destination.market,
        Destination.demands,
        Destination.stocks,
        Destination.more,
      ],
      more: [
        Destination.received,
        Destination.requests,
        Destination.offers,
        Destination.orders,
        Destination.notificationSettings,
        Destination.locations,
        Destination.profile,
      ],
    ),
    _ => null,
  };
}
