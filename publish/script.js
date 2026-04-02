// Скрипт для тестовой страницы Covskiy Folio
// Обработка кликов на логотипы и вывод в консоль

document.addEventListener('DOMContentLoaded', function() {
    console.log('Страница Covskiy Folio загружена');
    console.log('Готов к обработке кликов на логотипы');
    
    // Получаем элементы логотипов
    const abstractLogo = document.querySelector('.logo-abstract');
    const textLogo = document.querySelector('.logo-text');
    
    // Функция для обработки клика
    function handleLogoClick(event) {
        // Выводим сообщение в консоль
        console.log('clicked');
        
        // Дополнительная информация о клике
        console.log('Детали клика:', {
            timestamp: new Date().toISOString(),
            target: event.target.tagName,
            elementClass: event.target.className.baseVal || event.target.className,
            coordinates: { x: event.clientX, y: event.clientY }
        });
        
        // Добавляем анимацию клика
        event.target.classList.add('clicked');
        
        // Убираем класс анимации после завершения
        setTimeout(() => {
            event.target.classList.remove('clicked');
        }, 300);
        
        // Дополнительный визуальный feedback
        if (event.target.classList.contains('logo-abstract')) {
            console.log('Клик на абстрактном логотипе');
        } else if (event.target.classList.contains('logo-text')) {
            console.log('Клик на текстовом логотипе "Covskiy"');
        }
    }
    
    // Добавляем обработчики событий
    if (abstractLogo) {
        abstractLogo.addEventListener('click', handleLogoClick);
        console.log('Обработчик клика добавлен на абстрактный логотип');
    }
    
    if (textLogo) {
        textLogo.addEventListener('click', handleLogoClick);
        console.log('Обработчик клика добавлен на текстовый логотип');
    }
    
    // Дополнительная информация в консоль для отладки
    console.log('Скрипт инициализирован успешно');
    console.log('Для тестирования:');
    console.log('1. Кликните на абстрактный логотип (круг с геометрическими фигурами)');
    console.log('2. Кликните на текстовый логотип "Covskiy"');
    console.log('3. Проверьте консоль для просмотра сообщений "clicked"');
    
    // Функция для отображения статуса в консоли
    function showPageStatus() {
        const status = {
            pageTitle: document.title,
            logosCount: document.querySelectorAll('.logo-abstract, .logo-text').length,
            scriptsLoaded: true,
            clickHandlersActive: abstractLogo && textLogo,
            timestamp: new Date().toLocaleString('ru-RU')
        };
        
        console.log('Статус страницы:', status);
    }
    
    // Показываем статус при загрузке
    showPageStatus();
    
    // Также показываем статус при изменении видимости страницы
    document.addEventListener('visibilitychange', function() {
        if (!document.hidden) {
            console.log('Страница снова активна');
            showPageStatus();
        }
    });
});