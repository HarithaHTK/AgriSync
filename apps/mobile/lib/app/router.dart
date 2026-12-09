import 'package:agrisync/app/coming_screen.dart';
import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/app/more_screen.dart';
import 'package:agrisync/app/role_shell.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/app/start_screen.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/dev/gallery.dart';
import 'package:agrisync/features/assistant/presentation/assistant_screen.dart';
import 'package:agrisync/features/assistant/presentation/brief_screen.dart';
import 'package:agrisync/features/auth/presentation/login_screen.dart';
import 'package:agrisync/features/auth/presentation/register_screen.dart';
import 'package:agrisync/features/demands/presentation/demand_screen.dart';
import 'package:agrisync/features/demands/presentation/demands_screen.dart';
import 'package:agrisync/features/demands/presentation/new_demand_screen.dart';
import 'package:agrisync/features/home/presentation/home_screen.dart';
import 'package:agrisync/features/locations/presentation/location_form_screen.dart';
import 'package:agrisync/features/locations/presentation/locations_screen.dart';
import 'package:agrisync/features/market/presentation/market_offer_screen.dart';
import 'package:agrisync/features/market/presentation/market_screen.dart';
import 'package:agrisync/features/market/presentation/need_screen.dart';
import 'package:agrisync/features/market/presentation/produce_request_screen.dart';
import 'package:agrisync/features/market/presentation/request_screen.dart';
import 'package:agrisync/features/notifications/presentation/notification_settings_screen.dart';
import 'package:agrisync/features/notifications/presentation/notifications_screen.dart';
import 'package:agrisync/features/offers/presentation/edit_offer_screen.dart';
import 'package:agrisync/features/offers/presentation/offer_screen.dart';
import 'package:agrisync/features/orders/presentation/add_supplier_screen.dart';
import 'package:agrisync/features/orders/presentation/assign_stock_screen.dart';
import 'package:agrisync/features/orders/presentation/order_screen.dart';
import 'package:agrisync/features/orders/presentation/orders_screen.dart';
import 'package:agrisync/features/produce_plans/presentation/add_crop_screen.dart';
import 'package:agrisync/features/produce_plans/presentation/crop_screen.dart';
import 'package:agrisync/features/produce_plans/presentation/crop_status_screen.dart';
import 'package:agrisync/features/produce_plans/presentation/produce_screen.dart';
import 'package:agrisync/features/produce_plans/presentation/sell_crop_screen.dart';
import 'package:agrisync/features/profile/presentation/edit_profile_screen.dart';
import 'package:agrisync/features/profile/presentation/password_screen.dart';
import 'package:agrisync/features/profile/presentation/profile_screen.dart';
import 'package:agrisync/features/requests/presentation/received_detail_screen.dart';
import 'package:agrisync/features/requests/presentation/received_screen.dart';
import 'package:agrisync/features/requests/presentation/request_detail_screen.dart';
import 'package:agrisync/features/requests/presentation/requests_screen.dart';
import 'package:agrisync/features/stock/presentation/discard_lot_screen.dart';
import 'package:agrisync/features/stock/presentation/inspect_lot_screen.dart';
import 'package:agrisync/features/stock/presentation/lot_screen.dart';
import 'package:agrisync/features/stock/presentation/receive_screen.dart';
import 'package:agrisync/features/stock/presentation/sell_lot_screen.dart';
import 'package:agrisync/features/stock/presentation/stocks_screen.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

const _login = '/login';
const _register = '/login/register';
const _splash = '/splash';

final routerProvider = Provider<GoRouter>((ref) {
  // The tabs depend on the role, so signing in or out makes a new router. That
  // also forgets the previous person's screens.
  final menu = RoleMenu.of(
    ref.watch(sessionProvider.select((session) => session.value?.role)),
  );

  // Tells the router to run its redirect again when the session changes, or
  // the splash is over.
  final changed = ValueNotifier(0);
  ref.listen(sessionProvider, (_, _) => changed.value++);
  ref.listen(splashSeenProvider, (_, _) => changed.value++);

  // Where a signed-in person starts.
  final start = menu == null ? '/' : menu.tabs.first.path;

  // For screens that cover the tab bar.
  final root = GlobalKey<NavigatorState>();

  final router = GoRouter(
    navigatorKey: root,
    initialLocation: _splash,
    refreshListenable: changed,
    redirect: (context, state) {
      final where = state.matchedLocation;
      // The widget gallery is for developers and needs no sign-in.
      if (kDebugMode && where.startsWith('/gallery')) return null;
      final session = ref.read(sessionProvider);
      // The splash stays until it has been seen and the first check of the
      // saved sign-in is over.
      final firstCheck =
          session.isLoading && !session.hasValue && !session.hasError;
      if (!ref.read(splashSeenProvider) || firstCheck) {
        return where == _splash ? null : _splash;
      }
      // The saved sign-in couldn't be checked: the start screen has a retry.
      if (session.hasError) return where == '/' ? null : '/';
      final signedOutScreen = where == _login || where == _register;
      if (session.value == null) return signedOutScreen ? null : _login;
      // Portal-only accounts have one screen.
      if (menu == null) return where == '/' ? null : '/';
      return signedOutScreen || where == _splash || where == '/' ? start : null;
    },
    routes: [
      GoRoute(path: _splash, builder: (context, state) => const SplashScreen()),
      GoRoute(path: '/', builder: (context, state) => const StartScreen()),
      GoRoute(
        path: _login,
        builder: (context, state) => const LoginScreen(),
        routes: [
          // Under sign-in, so the phone's back button returns there.
          GoRoute(
            path: 'register',
            builder: (context, state) => const RegisterScreen(),
          ),
        ],
      ),
      if (menu != null) ...[
        StatefulShellRoute.indexedStack(
          builder: (context, state, shell) =>
              RoleShell(tabs: menu.tabs, shell: shell),
          branches: [
            for (final tab in menu.tabs)
              StatefulShellBranch(routes: [_route(tab, menu, root)]),
          ],
        ),
        // Opened from Home, over the tabs.
        GoRoute(
          path: '/assistant',
          builder: (context, state) => const AssistantScreen(),
        ),
        GoRoute(
          path: '/brief',
          builder: (context, state) => const BriefScreen(),
        ),
        // Opened from My stocks or an order, so it belongs to neither.
        GoRoute(
          path: '/incoming/:id',
          builder: (context, state) =>
              ReceiveScreen(id: state.pathParameters['id']!),
        ),
        // Opened from More, over the tabs.
        for (final item in menu.more) _route(item, menu, root),
        // An offer, opened from My stocks' On market or a notification.
        _route(Destination.offers, menu, root),
      ],
      if (kDebugMode) galleryRoute,
    ],
  );
  ref.onDispose(router.dispose);
  ref.onDispose(changed.dispose);
  return router;
});

/// My stocks' On market tab, which lists your offers.
const _onMarket = '/stocks?tab=market';

/// The screen of a destination. Feature tasks replace [ComingScreen] here.
GoRoute _route(
  Destination destination,
  RoleMenu menu,
  GlobalKey<NavigatorState> root,
) => GoRoute(
  path: destination.path,
  // The list of your offers is My stocks' On market tab now, as on the web
  // portal. Each offer keeps its path.
  redirect: destination == Destination.offers
      ? (context, state) =>
            state.uri.path == destination.path ? _onMarket : null
      : null,
  builder: (context, state) => switch (destination) {
    Destination.more => MoreScreen(items: menu.more),
    Destination.market => MarketScreen(
      product: state.uri.queryParameters['product'],
    ),
    Destination.produce => const ProduceScreen(),
    Destination.received => const ReceivedScreen(),
    Destination.requests => const RequestsScreen(),
    Destination.home => const HomeScreen(),
    Destination.orders => const OrdersScreen(),
    Destination.stocks => StocksScreen(tab: state.uri.queryParameters['tab']),
    Destination.demands => const DemandsScreen(),
    Destination.profile => const ProfileScreen(),
    Destination.notificationSettings => const NotificationSettingsScreen(),
    Destination.locations => const LocationsScreen(),
    _ => ComingScreen(destination),
  },
  routes: [
    // In Home's own stack, not over the tabs: what a notification opens may
    // belong to a tab, which can't be put on top of a screen outside them.
    if (destination == Destination.home)
      GoRoute(
        path: 'notifications',
        builder: (context, state) => const NotificationsScreen(),
      ),
    if (destination == Destination.profile) ...[
      GoRoute(
        path: 'edit',
        builder: (context, state) => const EditProfileScreen(),
      ),
      GoRoute(
        path: 'password',
        builder: (context, state) => const PasswordScreen(),
      ),
    ],
    if (destination == Destination.produce) ...[
      // Before ':id', which would otherwise take "new" for a crop.
      GoRoute(
        path: 'new',
        parentNavigatorKey: root,
        builder: (context, state) => const AddCropScreen(),
      ),
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            CropScreen(id: state.pathParameters['id']!),
        routes: [
          GoRoute(
            path: 'status',
            parentNavigatorKey: root,
            builder: (context, state) =>
                CropStatusScreen(id: state.pathParameters['id']!),
          ),
          GoRoute(
            path: 'sell',
            parentNavigatorKey: root,
            builder: (context, state) =>
                SellCropScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
    ],
    if (destination == Destination.locations) ...[
      // Before ':id', which would otherwise take "new" for a location.
      GoRoute(
        path: 'new',
        parentNavigatorKey: root,
        builder: (context, state) => const LocationFormScreen(),
      ),
      GoRoute(
        path: ':id',
        parentNavigatorKey: root,
        builder: (context, state) =>
            LocationFormScreen(id: state.pathParameters['id']),
      ),
    ],
    if (destination == Destination.demands) ...[
      // Before ':id', which would otherwise take "new" for a demand.
      GoRoute(
        path: 'new',
        parentNavigatorKey: root,
        builder: (context, state) => const NewDemandScreen(),
      ),
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            DemandScreen(id: state.pathParameters['id']!),
      ),
    ],
    if (destination == Destination.orders)
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            OrderScreen(id: state.pathParameters['id']!),
        routes: [
          // A form, so it covers the tab bar.
          GoRoute(
            path: 'assign',
            parentNavigatorKey: root,
            builder: (context, state) =>
                AssignStockScreen(id: state.pathParameters['id']!),
          ),
          GoRoute(
            path: 'supplier',
            parentNavigatorKey: root,
            builder: (context, state) =>
                AddSupplierScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
    if (destination == Destination.stocks)
      GoRoute(
        path: ':id',
        builder: (context, state) => LotScreen(id: state.pathParameters['id']!),
        routes: [
          // Forms, so they cover the tab bar.
          GoRoute(
            path: 'inspect',
            parentNavigatorKey: root,
            builder: (context, state) =>
                InspectLotScreen(id: state.pathParameters['id']!),
          ),
          GoRoute(
            path: 'sell',
            parentNavigatorKey: root,
            builder: (context, state) =>
                SellLotScreen(id: state.pathParameters['id']!),
          ),
          GoRoute(
            path: 'discard',
            parentNavigatorKey: root,
            builder: (context, state) =>
                DiscardLotScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
    if (destination == Destination.offers)
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            OfferScreen(id: state.pathParameters['id']!),
        routes: [
          GoRoute(
            path: 'edit',
            builder: (context, state) =>
                EditOfferScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
    if (destination == Destination.received)
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            ReceivedDetailScreen(id: state.pathParameters['id']!),
      ),
    if (destination == Destination.requests)
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            RequestDetailScreen(id: state.pathParameters['id']!),
      ),
    if (destination == Destination.market) ...[
      GoRoute(
        path: 'produce/:id',
        builder: (context, state) =>
            MarketOfferScreen(id: state.pathParameters['id']!),
        routes: [
          // A form, so it covers the tab bar.
          GoRoute(
            path: 'request',
            parentNavigatorKey: root,
            builder: (context, state) =>
                ProduceRequestScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
      GoRoute(
        path: ':id',
        builder: (context, state) =>
            NeedScreen(id: state.pathParameters['id']!),
        routes: [
          // A form, so it covers the tab bar.
          GoRoute(
            path: 'request',
            parentNavigatorKey: root,
            builder: (context, state) =>
                RequestScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
    ],
  ],
);
