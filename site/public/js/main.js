$(function () {
  scrollAncher();
  initDrawer();
  initTOC();
  initKvSlider();
  initScrollAnimation();
  initFloatingBanner();
});

//アンカースクロール処理
const scrollAncher = function () {
  $('a[href^="#"]').on("click", function () {
    const _offset = $("header").outerHeight();
    const href = $(this).attr("href"),
      target = $(href === "#" || href === "" ? "html" : href);
    target.velocity("scroll", {
      duration: 300,
      offset: -1 * _offset,
      easing: "easeInOutQuad",
    });
    return false;
  });
};

//サイドバー
const initDrawer = function () {
  const _drawer = $("#Drawer");
  const _wrapper = $("#Wrapper");
  _wrapper.after('<div class="l-overlay" id="Overlay"></div>');
  const _overlay = document.getElementById("Overlay");

  const scrollStop = function (event) {
    event.preventDefault();
  };

  //スクロール禁止用関数
  const noScrollOverlay = function () {
    _overlay.addEventListener("mousewheel", scrollStop, { passive: false });
    _overlay.addEventListener("touchmove", scrollStop, { passive: false });
  };

  //スクロール復活用関数
  const returnScrollOverlay = function () {
    _overlay.removeEventListener("mousewheel", scrollStop, { passive: false });
    _overlay.removeEventListener("touchmove", scrollStop, { passive: false });
  };

  $("#DrawerButton").on("click", function (e) {
    e.stopPropagation();
    e.preventDefault();

    _drawer.addClass("is-open");
    $("#Overlay").fadeIn();
    noScrollOverlay();

    $("#Overlay, #CloseButton, #DrawerMenu a").on("click", function () {
      _drawer.removeClass("is-open");
      $("#Overlay").fadeOut();
      returnScrollOverlay();
    });
  });
};

//TOCをハイライト
const initTOC = function() {
  if($('.ez-toc-list').length > 0) {
    if ($(window).width() >= 768) {
      $(window).scroll(function () {
        let position = $(this).scrollTop();
        let currentId = "";
  
        $('.ez-toc-section').each(function (index, element) {
          const y = $(element).offset().top;
          const id = $(element).attr('id');
          if (position > y - 120) {
            currentId = id;
          }
        });
  
        $(".ez-toc-link").each(function (index, element) {
          const href = $(element).attr('href');
          if ('#' + currentId == href) {
            $(element).css({'background-color': '#EEF1F3', 'font-weight': 500});
          } else {
            $(element).css({'background-color': 'inherit', 'font-weight': 'inherit'});
          }
        });
      });
    }
  }else{
    if($('.c-sideMenuCard__toc').length > 0){
      console.log('OK')
      $('.c-sideMenuCard__toc').parent('.c-sideMenuCard').remove();
    }
  }
}

// キービジュアル背景スライダーの自動切り替え＆インジケーター連携
const initKvSlider = function () {
  const $slider = $('#KvSlider');
  if ($slider.length === 0) return;

  const $slides = $slider.find('.p-keyVisualTop__slide');
  const $indicators = $('#KvIndicators').find('.p-kvIndicator');
  const totalSlides = $slides.length;
  let currentIndex = 0;
  let timerId = null;
  const interval = 6000; // 切り替え間隔（ミリ秒）

  if (totalSlides <= 1) return;

  // スライド切り替え関数
  const showSlide = function (index) {
    // 範囲外のインデックスをループさせる
    const nextIndex = (index + totalSlides) % totalSlides;
    const $oldSlide = $slides.filter('.is-active');
    const $nextSlide = $slides.eq(nextIndex);

    if ($oldSlide.length > 0 && !$oldSlide.is($nextSlide)) {
      // 古いスライドから is-active を外し、一時的に is-leaving を付与してフェードアウトさせる
      $oldSlide.removeClass('is-active').addClass('is-leaving');
      setTimeout(function () {
        $oldSlide.removeClass('is-leaving');
      }, 1200); // フェードアウト時間(1.2秒)後にクラスを削除
    }

    // 次のスライドをアクティブにする
    $nextSlide.addClass('is-active');

    // インジケーターの切り替え
    $indicators.removeClass('is-active');
    $indicators.eq(nextIndex).addClass('is-active');

    currentIndex = nextIndex;
  };


  // タイマー開始関数
  const startTimer = function () {
    if (timerId) clearInterval(timerId);
    timerId = setInterval(function () {
      showSlide(currentIndex + 1);
    }, interval);
  };

  // タイマー停止関数
  const stopTimer = function () {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  // インジケータークリック時のイベント
  $indicators.on('click', function (e) {
    e.preventDefault();
    const targetIndex = parseInt($(this).data('index'), 10);
    if (targetIndex === currentIndex) return;

    stopTimer();
    showSlide(targetIndex);
    startTimer();
  });

  // タイマーの初期起動
  startTimer();
};

// スクロール連動リッチアニメーション（IntersectionObserver）
const initScrollAnimation = function () {
  const fadeElements = document.querySelectorAll('.js-fade');
  const staggerContainers = document.querySelectorAll('.js-stagger-container');

  if (fadeElements.length === 0 && staggerContainers.length === 0) return;

  // 交差監視のオプション設定
  const observerOptions = {
    root: null, // ビューポートを基準とする
    rootMargin: '0px 0px -8% 0px', // 画面下部から8%入った位置で発火させる（チラ見え防止）
    threshold: 0.1 // 10%交差したら発火
  };

  // 通常要素用（ふわっと浮かび上がる単体要素）の監視オブジェクト
  const observer = new IntersectionObserver(function (entries, observer) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-animated');
        observer.unobserve(entry.target); // 一度アニメーションしたら監視を解除して軽量化
      }
    });
  }, observerOptions);

  fadeElements.forEach(function (el) {
    observer.observe(el);
  });

  // スタッガー（時間差フェードイン）要素用の監視オブジェクト
  const staggerObserver = new IntersectionObserver(function (entries, staggerObserver) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        const container = entry.target;
        const items = container.querySelectorAll('.js-stagger-item');
        
        items.forEach(function (item, index) {
          // 0.1秒ずつ遅延（ディレイ）をかけて浮かび上がらせる
          item.style.transitionDelay = (index * 0.1) + 's';
          item.classList.add('is-animated');
        });
        
        staggerObserver.unobserve(container); // アニメーション後に監視を解除
      }
    });
  }, observerOptions);

  staggerContainers.forEach(function (container) {
    staggerObserver.observe(container);
  });
};

// フローティングバナーの表示制御（フッター到達時の非表示）
const initFloatingBanner = () => {
  const footer = document.querySelector('.l-primaryFooter');
  const banner = document.querySelector('.p-kvBlogBanner');
  
  if (!footer || !banner) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      // フッターが画面に入ったらバナーを非表示にする
      if (entry.isIntersecting) {
        banner.classList.add('is-hidden');
      } else {
        banner.classList.remove('is-hidden');
      }
    });
  }, {
    root: null,
    rootMargin: '0px',
    threshold: 0
  });

  observer.observe(footer);
};
