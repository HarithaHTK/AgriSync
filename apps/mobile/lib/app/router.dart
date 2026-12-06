import 'package:agrisync/app/start_screen.dart';
import 'package:agrisync/dev/gallery.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

final routerProvider = Provider<GoRouter>((ref) {
  final router = GoRouter(
    routes: [
      GoRoute(path: '/', builder: (context, state) => const StartScreen()),
      if (kDebugMode) galleryRoute,
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
