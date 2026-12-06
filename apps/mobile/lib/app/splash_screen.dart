import 'dart:async';

import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/brand_header.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// How long the splash is shown, so the tagline can be read.
const splashDuration = Duration(seconds: 2);

/// Whether the splash has had its time. The router leaves it after that.
final splashSeenProvider = NotifierProvider<SplashSeen, bool>(SplashSeen.new);

class SplashSeen extends Notifier<bool> {
  @override
  bool build() => false;

  void done() => state = true;
}

/// The first screen: logo and tagline while the app gets ready.
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer(splashDuration, ref.read(splashSeenProvider.notifier).done);
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: EdgeInsets.all(Space.screen),
            child: BrandHeader(),
          ),
        ),
      ),
    );
  }
}
